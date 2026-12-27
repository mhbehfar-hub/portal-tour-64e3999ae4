'use strict';
/* Renderer for server-validated presentation data. No persistence or editor. */
window.portalFormLayout = function(root, readRules, afterPaint = () => {}, editing = () => true) {

  const all = (q, node = root) => Array.from(node.querySelectorAll(q));
  const nodes = new Map(), reverse = new Map(), cleanups = [];
  const titles = {line:'خط‌های بخش',caption:'عنوان فیلد',field:'فیلد',title:'عنوان',grid:'چیدمان',box:'باکس',button:'دکمه',tab:'تب',column:'ستون'};
  const stable = s => /^[A-Za-z][A-Za-z0-9._-]{0,99}$/.test(s || '') &&
    !/[0-9a-f]{8}-[0-9a-f]{4}-|\d{5,}/i.test(s);
  // Only fixed presentation slots. Never derive keys from letter values, links or row numbers.
  const letterSlots=new Map(Object.entries({
    'شماره نامه':'number','شماره نامه دبیرخانه':'number','شماره نامه فرستنده':'number',
    'شماره دبیرخانه':'registration_number','تاریخ نامه':'date','تاریخ نامه در منبع':'date',
    'نام مخاطب':'recipient','مخاطب':'recipient','نام فرستنده':'sender','فرستنده':'sender',
    'شخص مخاطب':'attention','عنوان شخص مخاطب':'attention_title','سمت شخص مخاطب':'position',
    'سمت مخاطب':'position','واحد مخاطب':'related_unit','نام همکار':'related_person',
    'موضوع':'subject','خلاصه متن نامه':'summary','متن نامه':'body','تنظیم‌کننده':'preparer',
    'نحوه دریافت':'receive_method','جهت ارسال':'send_format','نوع ارسال':'send_format',
    'نحوه ارسال':'physical_method','نحوه ارسال فیزیکی':'physical_method','نام واحد اقدام':'unit',
    'شماره استعلام':'inquiry_number','موضوع استعلام':'inquiry_subject','رونوشت‌ها':'copies',
    'شماره مرجع / نامهٔ فرستنده':'reference','وضعیت ثبت‌شده در منبع':'source_status',
    'نظر تنظیم‌کننده':'preparer_note','پیام‌رسان':'messenger','شماره گیرنده':'receiver_number',
    'نحوه ارسال الکترونیکی':'electronic_method','آدرس ایمیل':'email','آدرس ایمیل BCC':'bcc_email',
    'نوع پیام‌رسان':'messenger_type','شماره فکس':'fax','نام همکار گیرنده':'receive_person',
    'ایمیل دریافتی':'receive_email','شماره فرستنده':'sender_number','نام سامانه‌ها':'receive_system',
    'تاریخ دریافت':'received_date','توضیح':'receive_note'
  }));
  const labelKey = label => {
    const s = label.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ').trim();
    let n=2166136261;
    for(let i=0;i<s.length;i++) n=Math.imul(n^s.charCodeAt(i),16777619)>>>0;
    return 'b_'+n.toString(16).padStart(8,'0');
  };
  const dividers = 'hr,.oe section,.opportunity-conditions-section,.incoming-related-section,.lead-decision,.lead-decision .close-lead,.request-section-divider,.incoming-attachment-divider,.lead-attachments,.lead-referral,.opportunity-unit-opinion,.qrf-attachments,.qrf-extra,.estimate-review fieldset,[data-section-divider]';
  const ends='.opportunity-workflow .opportunity-tabs,.opportunity-workflow .lead-preview-heading,.opportunity-attachments-section:last-child';
  let lines=[],hitSide='top';
  function lineAt(x,y){
    for(const entry of lines){
      if(entry.removed)continue;
      const r=(entry.overlay||entry.el).getBoundingClientRect();
      if(r.width>0 && x>=r.left && x<=r.right && Math.abs(y-r[entry.side])<=7){
        hitSide=entry.side;return entry.el;
      }
    }
  }
  function scan(columns=true) {
    nodes.clear(); reverse.clear();
    const seen = new Set(), pendingTitles = new Map();
    function add(el, kind, id, label=null, control=null) {
      if (!el || !stable(id) || el.closest('[data-design-protected],#fd-profile,[data-record-history]')) return;
      const key = kind+':'+id;
      if (seen.has(key)) { nodes.delete(key); return; }
      seen.add(key);
      const text = label && Array.from(label.childNodes).filter(n=>n.nodeType===3 && n.data.trim());
      nodes.set(key,{el,kind,key,control,text:text?.length===1 ? text[0] : null});
    }
    for (const el of all('[data-design-key]')) {
      const [kind,id] = el.dataset.designKey.split(':');
      if (!['line','column'].includes(kind)&&Object.hasOwn(titles,kind)) add(el,kind,id,el.querySelector('label > span,legend,label') || (el.matches('label')?el.querySelector('span')||el:el),kind==='field'?el.querySelector('input:not([type=hidden]),textarea,select'):null);
    }
    for (const footer of all('footer.portal-release-footer')) add(footer,'box','releaseFooter');
    const buttons='button,.button,input[type=button],input[type=submit],input[type=reset]';
    const indexed=new Map();
    // Repeated rows use layout positions, never document IDs, addresses or filenames.
    function slot(name){
      const position=(indexed.get(name)||0)+1;
      indexed.set(name,position);
      return position===1?name:name+'.row'+position;
    }
    for(const link of all('.request-body-heading a[data-personal-texts-open]'))
      add(link,'button','letter.personalTexts',link.querySelector('span'));
    for(const logo of all('.letter-compose .request-company > img[data-company-symbol]'))
      add(logo,'button','letter.company.'+logo.dataset.companySymbol);
    for(const group of all('.request-repeat-group')){
      const id=group.matches('.request-related')?'related':group.querySelector('#request-add-cc')?'cc':
        group.querySelector('#request-add-attachment')?'attachments':null;
      if(!id)continue;
      const title=group.querySelector(':scope > legend > span');
      if(title)add(title,'title','letter.'+id,title);
      add(group,'box','letter.'+id);
    }
    for(const el of all('.request-companies,.request-related-value,.request-attachment-upload')){
      const companies=el.matches('.request-companies');
      add(el,companies?'grid':'button',slot(companies?'letter.companies':el.matches('.request-related-value')?'letter.relatedValue':'letter.upload'));
    }
    const backingSelect=c=>c.tagName==='SELECT' && (
      ((c.hidden||c.dataset.comboEnhanced==='1') && c.name &&
        c.nextElementSibling?.querySelector('input[data-combo-for]')?.dataset.comboFor===c.name) ||
      (c.hidden && c.dataset.contactReady==='1' && c.parentElement.querySelector('.request-contact-input'))
    );
    for (const control of all('input:not([type=hidden]):not([type=password]),select,textarea')) {
      if(control.matches?.('input[type=button],input[type=submit],input[type=reset]') || backingSelect(control))continue;
      const attachment=control.closest('.request-attachment-description');
      if(control.closest('.request-attachment-upload'))continue;
      const repeated=control.closest('.request-cc-row,.request-email-row');
      const field = control.getAttribute('data-design-field') || (attachment?slot('letter.attachmentDescription'):
        repeated && ['cc_text','electronic_to','electronic_bcc'].includes(control.name)?slot(control.name):
        control.name || control.dataset.comboFor || control.id.replace(/^id_/,''));
      const dialog=control.closest('dialog');
      const id=dialog && stable(dialog.id) && stable(field) ? dialog.id+'.'+field : field;
      if (!stable(id) || /password|csrf|token|secret/i.test(id)) continue;
      const owner = attachment?null:control.labels?.[0];
      const label = owner?.querySelector(':scope > .field-label,:scope > .label') || owner;
      const el = control.closest('.opportunity-property,.opportunity-inline-field,.lead-field,.letter-inline-field,.report-field,.request-field,.person-field,.incoming-field,.qrf-field,.form-field,.field,.form-group,.control-group,.form-row > div,.form-grid > div,.profile-grid > div,.qw-form-grid > div') || control.closest('label') || control;
      if (!el.hasAttribute('data-design-key') && !control.hasAttribute('data-design-key')) {
        const container=attachment||repeated||(all('input:not([type=hidden]),textarea,select',el).filter(c=>!backingSelect(c)).length>1 ? control : el);
        add(container,'field',id,label,control);
        if(label && label!==container && !label.contains?.(control))add(label,'caption',id,label);
      }
    }
    for(const caption of all('dl.letter-record-data > div > dt')){
      const value=caption.nextElementSibling;
      const slot=letterSlots.get(caption.textContent.trim());
      if(!slot || value?.tagName!=='DD' || caption.children.length)continue;
      const id='letter.'+slot;
      add(caption.parentElement,'field',id,caption,value);
      add(caption,'caption',id,caption);
    }
    const pendingButtons=[];
    for (const el of all('h1,h2,h3,legend,[role="heading"][aria-level="1"],.card,fieldset,[class$="-grid"],[class$="-actions"],[class$="-tabs"],[class$="-panel"],.form-grid,.profile-grid,.portal-form-surface,.form-actions,.portal-form-tabs,.ux-compose-preview,.incoming-preview,.opportunity-native-viewer,.qw-viewer,.advert-preview,.letter-record-preview,.ux-doc-main,.ux-doc-actions,[role=tab],'+buttons+',.portal-form-tabs a')) {
      if (el.hasAttribute('data-design-key') || el.closest('table,[role=dialog],.portal-edit-control')) continue;
      if(el.matches('.delivery-options > button[data-channel]')){
        add(el,'button','letter.delivery.'+el.dataset.channel,el);
        continue;
      }
      if(el.matches('button[data-email-add],.request-repeat-group .request-row-remove,.request-email-row .request-row-remove')){
        const group=el.closest('[data-email-rows]')?.dataset.emailRows;
        const id=el.dataset.emailAdd?'add.'+el.dataset.emailAdd:'remove.'+(group|| (el.closest('.request-cc-row')?'cc':'attachment'));
        add(el,'button',slot('letter.'+id));
        continue;
      }
      const kind = el.matches('[role=tab],.portal-form-tabs > :is(a,button)')?'tab':
        el.matches(buttons)?'button':el.matches('h1,h2,h3,legend,[role="heading"][aria-level="1"]')?'title':
        el.matches('.form-grid,.profile-grid,.form-actions,.portal-form-tabs,[class$="-grid"],[class$="-actions"],[class$="-tabs"]')?'grid':'box';
      const cls = Array.from(el.classList).find(c=>!['active','selected','disabled','hidden','open','card','button'].includes(c));
      const id = el.id || el.getAttribute('aria-controls') || el.getAttribute('data-tab') ||
        (el.name && stable(el.value) ? el.name+'.'+el.value : '') || cls ||
        (kind==='button' ? 'action.'+el.type : el.tagName.toLowerCase());
      const caption=kind==='tab'||el.matches('legend,h2,h3,[data-design-caption]');
      const stableTitle=kind==='title' && !el.id && caption && !el.querySelector('input,button,select,textarea')
        && !/[0-9۰-۹]/.test(el.textContent) && el.textContent.trim().length<=80;
      const staticHeading=el.matches('h1') && !el.children.length && !/[0-9۰-۹]/.test(el.textContent);
      add(el,kind,id,caption||staticHeading?el:null);
      if(stableTitle)pendingTitles.set(el,id);
      if(kind==='button' && !el.id && stable(id))pendingButtons.push([el,id]);
    }
    // Preserve unique legacy keys. Only disambiguate duplicated static headings.
    for(const [el,id] of pendingTitles){
      if(!nodes.has('title:'+id))add(el,'title','heading.'+labelKey(el.textContent),el);
    }
    // Keep previously saved keys. Resolve duplicate CSS classes only by structural hooks.
    for(const [el,id] of pendingButtons){
      if(nodes.has('button:'+id))continue;
      const hook=el.getAttributeNames().find(k=>/^data-[a-z-]+-(submit|save|send|cancel|close|add|remove)$/.test(k));
      const formId=el.form?.id;
      if(hook)add(el,'button','hook.'+hook);
      else if(stable(formId))add(el,'button','form.'+formId+'.'+id);
    }
    lines=[...all(dividers).map(el=>({el,side:'top'})),...all(ends).map(el=>({el,side:'bottom'}))]
      .filter(({el})=>!el.closest('table,[data-design-protected],[data-record-history]'));
    if(lines.length)nodes.set('line:section',{kind:'line',key:'line:section',...(lines.find(v=>v.el.getClientRects().length)||lines[0])});
    for(const table of columns?all('table'):[]) {
      const head = table.tHead?.rows[0];
      if (!head || table.tHead.rows.length!==1 || Array.prototype.some.call(table.rows,r=>r.cells.length!==head.cells.length ||
          Array.from(r.cells).some(c=>c.colSpan!==1 || c.rowSpan!==1))) continue;
      const name = table.dataset.documentList || table.id || 'list';
      for(const th of head.cells) {
        if (th.dataset.documentFixed) continue;
        const id = th.dataset.designKey?.split(':')[1] || th.dataset.extraColumn || th.dataset.columnKey || th.id || labelKey(th.textContent);
        add(th,'column',name+'.'+id,th);
      }
    }
    for (const [k,v] of nodes) {
      if(v.kind!=='line') reverse.set(v.el,k);
      if(v.control){
        reverse.set(v.control,k);
        const trigger=v.el.querySelector?.('.opportunity-select-trigger,.portal-combo-trigger');
        const amount=v.control.closest('.opportunity-amount');
        const frame=v.control.closest('.request-choice-control,.request-attachment-description,.request-number-entry');
        if(frame){
          v.visual=frame;
          v.inner=v.control;
          const toggle=frame.querySelector('.request-choice-toggle');
          if(toggle)reverse.set(toggle,k);
        }else if(amount){
          v.visual=amount;
          v.unit=amount.querySelector('.opportunity-amount-unit');
          if(v.unit)reverse.set(v.unit,k);
        }else if(trigger && !v.control.getClientRects?.().length){
          v.visual=trigger;
        }
      }
    }
    // Map the visible surface to the field even when a nested trigger was indexed.
    for(const [key,item] of nodes)if(item.visual)reverse.set(item.visual,key);
  }
  function style(el, prop, value) {
    const old = el.style.getPropertyValue(prop), priority = el.style.getPropertyPriority(prop);
    el.style.setProperty(prop,value,'important');
    const written = el.style.getPropertyValue(prop);
    cleanups.push(()=>{if(el.style.getPropertyValue(prop)===written) el.style.setProperty(prop,old,priority)});
  }
  const currentLine=el=>lines.find(v=>v.el===el && v.side===hitSide);
  function paintLines(rules){
    const shared=rules['line:section']||{};
    for(const [key,item] of nodes){
      const side=rules[key]?.divider;
      if(!side||item.el.closest('table,[data-design-protected],[data-record-history]'))continue;
      let entry=lines.find(v=>v.el===item.el && v.side===side);
      if(!entry)lines.push(entry={el:item.el,side});
      entry.anchor=key;
    }
    if(lines.length && !nodes.has('line:section'))
      nodes.set('line:section',{kind:'line',key:'line:section',...lines[0]});
    for(const entry of lines){
      const el=entry.el;
      const identity=entry.anchor||reverse.get(el)||el.id||el.querySelector?.('[name]')?.name||
        Array.from(el.classList||[]).find(c=>!['active','hidden','open'].includes(c));
      if(identity)entry.id=labelKey(entry.side+':'+identity);
    }
    const counts=new Map();
    for(const entry of lines)counts.set(entry.id,(counts.get(entry.id)||0)+1);
    for(const entry of lines){
      const {el,side}=entry;
      if(counts.get(entry.id)>1)entry.id=null;
      const edge='border-'+side;
      if(entry.id && shared.removed?.includes(entry.id)){
        entry.removed=true;style(el,edge+'-style','none');
        if(el.tagName==='HR')style(el,'display','none');
        continue;
      }
      const color=shared.color||(entry.anchor?'#94a9c5':null);
      const stroke=shared.stroke||(entry.anchor?1:null);
      if(color)style(el,edge+'-color',color);
      if(stroke)style(el,edge+'-width',stroke+'px');
      if(shared.pattern||stroke||color)style(el,edge+'-style',shared.pattern||'solid');
      const form=el.closest('form,.portal-form-surface')||root;
      if(shared.extent!=='form'||el===form||!el.ownerDocument)continue;
      if(el.matches('hr,input,select,textarea')){
        if(el.matches('hr')){
          const box=form.getBoundingClientRect();
          style(el,'width',box.width+'px');
          style(el,'max-width','none');
          style(el,'translate',(box.left-el.getBoundingClientRect().left)+'px 0');
        }
        continue;
      }
      const css=getComputedStyle(el), rule=css[side==='top'?'borderTop':'borderBottom'];
      if(css.position==='static')style(el,'position','relative');
      const bar=entry.overlay=el.ownerDocument.createElement('span');
      bar.setAttribute('aria-hidden','true');
      bar.style.cssText='position:absolute;pointer-events:none;height:0;display:block;margin:0;padding:0';
      bar.style.borderTop=rule;
      bar.style[side]='-'+css[side==='top'?'borderTopWidth':'borderBottomWidth'];
      style(el,edge+'-color','transparent');
      el.append(bar);
      const fit=()=>{
        const box=form.getBoundingClientRect();
        bar.style.left=(box.left-el.getBoundingClientRect().left-el.clientLeft)+'px';
        bar.style.width=box.width+'px';
      };
      fit();
      const resize=new ResizeObserver(fit);
      resize.observe(form);resize.observe(el);
      cleanups.push(()=>{resize.disconnect();bar.remove()});
    }
  }
  // Keep the control's outer footprint intact: width lost at the right becomes
  // physical right margin, independent of the direction of the parent.
  function controlEdge(item){
    const target=item.visual||item.control;
    if(!target||target.matches?.('input[type=checkbox],input[type=radio]'))return null;
    const rect=target.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    const label=target.labels?.[0]||item.control?.labels?.[0]||item.text?.parentElement;
    const bounds=label?.getBoundingClientRect?.();
    const sameRow=bounds && bounds.left>=rect.right-0.5 && bounds.top<rect.bottom && bounds.bottom>rect.top;
    const room=sameRow?Math.max(0,Math.floor(bounds.left-rect.right-2)):0;
    return {target,rect,min:-Math.min(800,room),max:Math.max(0,Math.min(2000,Math.floor(rect.width-40)))};
  }
  function resizeControl(item,value){
    const edge=controlEdge(item);
    if(!edge)return;
    const {target,rect,min,max}=edge;
    const inset=Math.min(max,Math.max(min,value));
    item.appliedInset=inset;
    if(!inset)return;
    const margin=parseFloat(getComputedStyle(target).marginRight)||0;
    const width=(rect.width-inset)+'px';
    style(target,'box-sizing','border-box');
    if(item.inner && target.matches('.request-choice-control')){
      style(item.inner,'box-sizing','border-box');
      style(item.inner,'width','100%');
      style(item.inner,'min-width','0');
      for(const side of ['top','right','bottom','left'])style(item.inner,'border-'+side+'-width','0px');
    }
    for(const prop of ['width','min-width','max-width'])style(target,prop,width);
    if(getComputedStyle(target.parentElement).display.includes('flex'))style(target,'flex','0 0 '+width);
    style(target,'margin-right',(margin+inset)+'px');
  }
  // Values never enter the layout. Resolve only single, visible slots on this page.
  const titleFields={original:'عنوان اصلی',kind:'نوع فرصت',number:'شماره سند یا نامه',
    customer:'نام مشتری',subject:'موضوع',recipient:'مخاطب',sender:'فرستنده',date:'تاریخ نامه',literal:'متن ثابت'};
  const titleSlots={
    kind:['.opportunity-heading-kind',[]],
    number:['.opportunity-heading-number,.letter-compose-number',['letter.number','letter.registration_number','letter_number','document_number','opportunity_number']],
    customer:['[data-opportunity-heading-contact]',['customer_name','customer','contact_name','contact']],
    subject:['[data-opportunity-heading-subject]',['subject','letter.subject']],
    recipient:['',['recipient','letter.recipient']],sender:['',['sender','letter.sender']],
    date:['',['letter.date','letter_date']]
  };
  function pageValues(el){
    const visible=n=>n && n.getClientRects().length && !n.closest('[hidden],[aria-hidden=true],[data-design-protected],[data-record-history],dialog,[role=dialog]') &&
      getComputedStyle(n).visibility==='visible';
    const values={original:el.innerText.trim(),literal:''};
    if(el.matches('.letter-direction-label') || el.closest('.opportunity-heading'))values.number='';
    for(const [field,[selector,ids]] of Object.entries(titleSlots)){
      const part=selector && el.querySelector(selector);
      if(part){
        values[field]=visible(part)?part.innerText.trim():'';
        continue;
      }
      for(const id of ids){
        const item=nodes.get('field:'+id), n=item?.visual||item?.control;
        if(!visible(n))continue;
        if(n.matches('select'))values[field]=n.value?n.selectedOptions[0]?.label.trim()||'':'';
        else if(n.matches('input[type=text],input:not([type]),input[type=date],input[type=number],textarea'))values[field]=n.value.trim();
        else if(n.matches('dd'))values[field]=n.innerText.trim();
        if(values[field])break;
      }
    }
    return values;
  }
  function nativeTitle(el){
    const map=new Map();
    const parts=[];
    for(const n of el.querySelectorAll('.opportunity-heading-kind,.opportunity-heading-number,.opportunity-heading-customer,.opportunity-heading-subject,.letter-compose-number')){
      const field=['kind','customer','subject'].find(k=>n.classList.contains('opportunity-heading-'+k))||'number';
      map.set(n,parts.length);
      parts.push({field,sep:field==='subject'?' - ':field==='number'?'   ':' '});
    }
    if(!parts.length)parts.push({field:'original'});
    return {map,parts};
  }
  function composeTitle(el,parts,values){
    const output=document.createElement('span');
    output.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;min-width:0;line-height:1.55';
    for(const [index,part] of parts.entries()){
      const value=part.field==='literal'?part.text:values[part.field];
      if(!value)continue;
      if(output.childNodes.length)output.append(part.sep??' - ');
      const node=document.createElement('bdi');
      node.dir=part.field==='number'?'ltr':'auto';
      node.setAttribute('data-fd-part',String(index));
      node.textContent=value;
      if(['kind','number','customer','subject'].includes(part.field)){
        const original=el.querySelector('.opportunity-heading-'+part.field);
        if(original){
          const base=getComputedStyle(original);
          node.style.color=base.color;
          node.style.fontWeight=base.fontWeight;
          node.style.fontSize=base.fontSize;
        }
      }
      if(part.color)node.style.setProperty('color',part.color,'important');
      if(part.size)node.style.setProperty('font-size',part.size+'px','important');
      if(part.weight)node.style.setProperty('font-weight',part.weight,'important');
      output.append(node);
    }
    if(!output.childNodes.length)return;
    for(const child of Array.from(el.childNodes)){
      if(child.nodeType===3){
        const old=child.data;
        child.data='';
        cleanups.push(()=>{if(child.data==='')child.data=old});
      }else if(child.nodeType===1 && !child.matches('.letter-heading-mark,img,svg,picture') &&
               !child.querySelector('img,svg,button,a,input,select,textarea'))style(child,'display','none');
    }
    el.append(output);
    cleanups.push(()=>output.remove());
  }
  // Identify the slot by its local structure and a stable designer anchor, never its text/value.
  const excludedCss='script,style,noscript,template,meta,link,iframe,[hidden],input[type=hidden],input[type=password],#fd-profile,#fd-ribbon,#fd-auth,[data-design-protected],[data-record-history]';
  let paths=new WeakMap(),ordinals=new WeakMap(),cssTargets=null;
  const cssUndo=[];
  function cssKey(n){
    if(!n||!root.contains(n)||n.closest(excludedCss))return null;
    if(paths.has(n))return paths.get(n);
    const anchor=reverse.get(n);
    const signature=n.localName+'.'+Array.from(n.classList).filter(c=>stable(c)&&!/^(active|open|selected|disabled|hidden|is-|has-|fd-)/.test(c)).sort().join('.');
    let path;
    if(n===root)path='main';
    else if(anchor && !anchor.startsWith('line:')){
      const item=nodes.get(anchor);
      const role=item?.el===n?'wrapper':item?.control===n?'control':item?.visual===n?'visual':'inner';
      path=anchor+'/'+role+'/'+n.localName;
    }
    else {
      if(!ordinals.has(n)){
        const counts=new Map();
        for(const child of n.parentElement.children){
          const index=counts.get(child.localName)||0;
          ordinals.set(child,index);
          counts.set(child.localName,index+1);
        }
      }
      const ordinal=ordinals.get(n);
      path=cssKey(n.parentElement)+'/'+signature+':'+ordinal;
    }
    let a=2166136261,b=5381;
    for(let i=0;i<path.length;i++){
      a=Math.imul(a^path.charCodeAt(i),16777619);
      b=Math.imul(b,33)^path.charCodeAt(i);
    }
    const key='css:s'+[a,b].map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
    paths.set(n,key);
    return key;
  }
  function clearCss(){
    while(cssUndo.length)cssUndo.pop()();
  }
  function renderCss(rules){
    clearCss();
    const keys=Object.keys(rules).filter(k=>k.startsWith('css:'));
    if(!keys.length)return;
    if(!cssTargets){
      cssTargets=new Map();
      for(const n of [root,...all('*')]){
        const key=cssKey(n);
        if(key)cssTargets.set(key,cssTargets.has(key)?null:n);
      }
    }
    for(const key of keys){
      const n=cssTargets.get(key);
      if(!n || !n.isConnected)continue;
      if(!n.hasAttribute('style'))cssUndo.push(()=>{
        if(n.getAttribute('style')==='')n.removeAttribute('style');
      });
      const declarations=document.createElement('span').style;
      for(const [prop,value] of Object.entries(rules[key]))declarations.setProperty(prop,value);
      for(let i=0;i<declarations.length;i++){
        const prop=declarations[i],value=declarations.getPropertyValue(prop);
        const old=n.style.getPropertyValue(prop),priority=n.style.getPropertyPriority(prop);
        n.style.setProperty(prop,value,'important');
        const applied=n.style.getPropertyValue(prop);
        cssUndo.push(()=>{
          if(n.style.getPropertyValue(prop)===applied && n.style.getPropertyPriority(prop)==='important')
            n.style.setProperty(prop,old,priority);
        });
      }
    }
  }
  function paint() {
    clearCss();paths=new WeakMap();ordinals=new WeakMap();cssTargets=null;
    observer.disconnect();
    while(cleanups.length) cleanups.pop()();
    const rules = readRules();
    if(!rules){nodes.clear();reverse.clear();return;}
    scan(editing() || Object.keys(rules).some(key=>key.startsWith('column:')||key.startsWith('css:')));
    const primary=all('h1,[role="heading"][aria-level="1"]').filter(el=>!el.closest('dialog,[role=dialog],[data-design-protected],[data-record-history],.wc-sr,.sr-only,.visually-hidden') &&
      (el.textContent.trim() || !el.querySelector('img,svg,picture')));
    if(!primary.length)primary.push(...all('h2').filter(n=>!n.closest('dialog,[role=dialog],[data-design-protected],[data-record-history]')).slice(0,1));
    // Keep an unambiguous page title selectable even when another heading shares its class.
    if(primary.length===1 && !reverse.has(primary[0]) && !nodes.has('title:pageHeading')){
      const el=primary[0],key='title:pageHeading';
      nodes.set(key,{el,key,kind:'title'});
      reverse.set(el,key);
    }
    for(const item of nodes.values()){
      if(item.kind==='title' && primary.includes(item.el)){
        item.pageTitle=pageValues(item.el);
        item.nativeTitle=nativeTitle(item.el);
      }
    }
    const tables = new Set();
    for(const [key,p] of Object.entries(rules)){
      const item=nodes.get(key);
      if(p.columns && item && getComputedStyle(item.el).display.includes('grid'))
        style(item.el,'grid-template-columns','repeat('+p.columns+',minmax(0,1fr))');
    }
    for(const [key,p] of Object.entries(rules).sort(([a],[b])=>Number(a.startsWith('caption:'))-Number(b.startsWith('caption:')))) {
      const item=nodes.get(key);
      if(!item) continue;
      const {el,kind,text}=item;
      const control=item.visual||item.control;
      if(key==='box:releaseFooter'){
        if(p.spaceAbove!=null)style(el,'margin-top',p.spaceAbove+'px');
        if(p.paddingY!=null)style(el,'padding-block',p.paddingY+'px');
        if(p.gap===0)style(el,'gap','0px');
        for(const child of all('small,span,bdi',el)){
          if(p.size)style(child,'font-size','inherit');
          if(p.color)style(child,'color','inherit');
          if(p.weight)style(child,'font-weight','inherit');
        }
      }
      // Glass letters distinguish multiline values with [style]. Keep the original radius.
      if(control?.tagName==='DD' && !control.hasAttribute('style')){
        const radius=getComputedStyle(control).borderRadius;
        if(radius){
          cleanups.push(()=>{if(control.getAttribute('style')==='')control.removeAttribute('style')});
          style(control,'border-radius',radius);
        }
      }
      if(kind==='line')continue;
      const surface=control||el;
      if(p.radius!=null)style(surface,'border-radius',p.radius+'px');
      if(p.fill && !surface.matches?.(':disabled,[readonly],[aria-disabled=true]')){
        style(surface,'background-color',p.fill);
        if(kind==='button'||kind==='tab')style(surface,'background-image','none');
      }
      if(p.edge){
        style(surface,'border-color',p.edge);
        if(getComputedStyle(surface).borderTopStyle==='none')
          style(surface,'box-shadow','inset 0 0 0 1px '+p.edge);
      }
      if((kind==='field'||kind==='button') && (p.dx||p.dy)){
        if(kind==='button' && getComputedStyle(el).display==='inline')style(el,'display','inline-block');
        style(el,'translate',(p.dx||0)+'px '+(p.dy||0)+'px');
      }
      if(kind==='title' && el.matches('h1')){
        for(const child of all('span,bdi,strong,em',el)){
          const part=['kind','customer','number','subject'].find(k=>child.closest('.opportunity-heading-'+k));
          const color=(part && p[part+'Color'])||p.color;
          if(color)style(child,'color',color);
          if(p.size)style(child,'font-size',p.size+'px');
          if(p.weight)style(child,'font-weight',p.weight);
        }
      }
      if(p.label && text && ['field','caption','title','tab','column'].includes(kind)) {
        const old=text.data;
        text.data=p.label;
        cleanups.push(()=>{if(text.data===p.label) text.data=old});
      }
      if(kind==='column') {
        if(el.tagName!=='TH'||!el.closest('thead')) continue;
        tables.add(el.closest('table'));
        if(p.pixels) for(const prop of ['width','min-width']) style(el,prop,p.pixels+'px');
      } else {
        if(p.order!=null && /flex|grid/.test(getComputedStyle(el.parentElement).display)) style(el,'order',p.order);
        if(p.width) {
          style(el,'width',p.width+'%');
          if(getComputedStyle(el).display==='inline')style(el,'display','inline-block');
          if(getComputedStyle(el.parentElement).display.includes('flex'))style(el,'flex','0 1 '+p.width+'%');
        }
        if(p.height) {
          style(control || el,'min-height',p.height+'px');
          if(control && !['TEXTAREA','DD'].includes(control.tagName)){
            style(control,'height',p.height+'px');
            style(control,'box-sizing','border-box');
            if(item.inner){
              style(item.inner,'box-sizing','border-box');
              style(item.inner,'min-height','0');
              style(item.inner,'height','100%');
            }
            if(p.height<40){
              style(control,'padding-block','0px');
              style(control,'line-height','1.25');
            }
          }
        }
        if(p.span && getComputedStyle(el.parentElement).display.includes('grid'))
          style(el,'grid-column','span '+Math.min(p.span,getComputedStyle(el.parentElement).gridTemplateColumns.split(' ').length));
        if(p.gap) style(el,'gap',p.gap+'px');
      }
      for(const target of new Set([el,control,item.inner,item.unit,item.unit && item.control,text?.parentElement].filter(Boolean))) {
        if(p.size) style(target,'font-size',p.size+'px');
        if(p.weight) style(target,'font-weight',p.weight);
        if(p.color) style(target,'color',p.color);
        if(p.align) style(target,'text-align',p.align);
      }
    }
    for(const item of nodes.values()){
      const inset=rules[item.key]?.rightInset;
      if(item.kind==='field' && inset)resizeControl(item,inset);
    }
    // Move cells visually only. Never detach inputs or change cellIndex / submitted order.
    for(const table of tables) {
      const heads=Array.from(table.tHead.rows[0].cells);
      const movable=heads.filter(h=>reverse.has(h));
      const sorted=movable.slice().sort((a,b)=>(rules[reverse.get(a)]?.order??a.cellIndex)-(rules[reverse.get(b)]?.order??b.cellIndex));
      const rtl=getComputedStyle(table).direction==='rtl';
      const spacing=parseFloat(getComputedStyle(table).borderSpacing)||0;
      const widths=heads.map(h=>h.getBoundingClientRect().width+spacing);
      let before=0,after=0;
      const starts=heads.map((h,j)=>{const x=before;before+=widths[j];return x});
      for(const th of heads) {
        const h=reverse.has(th)?sorted.shift():th;
        const delta=(after-starts[h.cellIndex])*(rtl?-1:1);
        after+=widths[h.cellIndex];
        if(delta) for(const row of table.rows) style(row.cells[h.cellIndex],'translate',delta+'px 0');
      }
    }
    for(const [key,item] of nodes){
      const p=rules[key];
      if(item.pageTitle && p?.parts){
        if(p.label && item.text)item.pageTitle.original=p.label;
        composeTitle(item.el,p.parts,item.pageTitle);
      }
    }
    renderCss(rules);
    paintLines(rules);
    observer.observe(root,{childList:true,subtree:true});
    afterPaint();
  }
  let frame;
  const refresh=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(paint)};
  const observer=new MutationObserver(changes=>{
    if(changes.some(c=>c.target.closest?.('h1') || [...c.addedNodes,...c.removedNodes].some(n=>n.nodeType===1))) refresh();
  });
  const valueChanged=()=>{if([...nodes.values()].some(n=>n.pageTitle && readRules()?.[n.key]?.parts))refresh()};
  root.addEventListener?.('input',valueChanged);
  root.addEventListener?.('change',valueChanged);
  return {cssKey,renderCss,titleFields,nodes, reverse, titles, paint, refresh, controlEdge, currentLine, lineAt, lineSide:()=>hitSide};
};
