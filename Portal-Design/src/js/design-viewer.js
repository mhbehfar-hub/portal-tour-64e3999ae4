/* Embedded only in the downloaded file. No network, storage or account context. */
;(() => {
  const $=id=>document.getElementById(id);
  const {pages,styles,common,glass,missing}=JSON.parse($('review-data').textContent);
  const rules=JSON.parse($('review-rules').textContent);
  const html=document.documentElement, root=$('main-content'), picker=$('review-pages');
  const all=q=>Array.from(root.querySelectorAll(q));
  const fa=n=>n.toLocaleString('fa-IR');
  const norm=s=>s.toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s‌]/g,'');
  const entries=Object.entries(pages);
  const unmapped=entries.filter(([,p])=>!p.family).map(([,p])=>p.title);
  $('review-report').textContent='تعداد نماها '+fa(entries.length)+'، خانواده‌های دارای تنظیمات ذخیره‌شده '+fa(Object.keys(rules).length)+
    '، نماهای ساخته‌نشده '+fa(missing.length)+' '+missing.join('، ')+
    ' · نماهای بدون نگاشت شخصی '+fa(unmapped.length)+' '+unmapped.join('، ')+
    ' · فیلدهای مستقل و داده‌های پویا نمونه‌اند. متن‌های شخصی و پیش‌نویس‌ها منتقل نشده‌اند.';
  const index=entries.map(([key,p])=>[key,norm(p.title+p.category+p.body.replace(/<[^>]*>/g,' '))]);
  let current='',lab=true;
  const band=()=>innerWidth<640?'small':innerWidth<1024?'medium':'wide';
  function paintRules(){
    const p=pages[current];
    const layout=lab?rules[p?.family]?.[band()]:null;
    const theme=layout?.['grid:lab.theme'];
    for(const key of ['glass','tint','accent','boxRadius','menuRadius','buttonRadius','fieldRadius','panelGap']){
      const value=theme?.[key];
      if(value==null)html.style.removeProperty('--fd-'+key);
      else html.style.setProperty('--fd-'+key,value+(typeof value==='string'?'':key==='glass'?'%':'px'));
    }
    const split=layout?.['grid:lab.panes']?.split;
    if(split)html.dataset.fdSplit=String(split);else delete html.dataset.fdSplit;
    html.toggleAttribute('data-fd-lab',lab);
    $('review-b').setAttribute('aria-pressed',String(lab));
    $('review-info').textContent='دادهٔ ساختگی · '+fa(picker.options.length)+' نما · '+
      (!lab?'پایه':!p?.family?'بدون نگاشت شخصی':layout&&Object.keys(layout).length?'طرح ذخیره‌شدهٔ B':'B پیش‌فرض');
    return layout&&Object.keys(layout).length?layout:null;
  }
  const renderer=window.portalFormLayout(root,paintRules,()=>{},()=>false);
  function show(key){
    const p=pages[key];
    if(!p)return;
    current=key;picker.value=key;
    document.title=p.title+' | مرور آفلاین';
    $('review-styles').textContent=[...common,...p.assets].map(n=>styles[n]||'').join('\n')+'\n'+p.style+'\n'+glass;
    const template=document.createElement('template');
    template.innerHTML=p.body;
    const main=template.content.querySelector('main#main-content');
    root.replaceChildren(...(main||template.content).childNodes);
    if(!root.querySelector('h1')){const h=document.createElement('h1');h.textContent=p.title;root.prepend(h)}
    const actions=$('review-actions');actions.replaceChildren();
    function action(text,fn){
      const b=document.createElement('button');b.textContent=text;b.onclick=fn;actions.append(b);
    }
    all('dialog').forEach((d,i)=>{
      action(d.querySelector('h2,h3,legend')?.textContent||'پنجره '+fa(i+1),()=>{if(!d.open)d.showModal()});
      const b=document.createElement('button');b.textContent='بستن';b.onclick=()=>d.close();d.prepend(b);
    });
    const cards=all('.contact-card-tabs a');
    function card(i){
      cards.forEach((b,j)=>b.setAttribute('aria-selected',String(i===j)));
      all('.contact-card-panel').forEach((el,j)=>el.hidden=j!==i);
    }
    if(cards.length){card(0);cards.forEach((b,i)=>b.onclick=()=>card(i))}
    const tabs=all('[data-workflow-tab]');
    for(const t of tabs)t.onclick=()=>{
      tabs.forEach(b=>{b.setAttribute('aria-selected',String(b===t));b.tabIndex=b===t?0:-1});
      all('[data-workflow-panel]').forEach(panel=>panel.hidden=panel.dataset.workflowPanel!==t.dataset.workflowTab);
      renderer.refresh();
    };
    for(const a of all('a[role=link]')){
      a.onkeydown=e=>{if(e.key==='Enter')a.click()};
      const target=entries.find(([,q])=>q.group===p.group&&q.variant&&norm(q.variant)===norm(a.textContent));
      if(target)a.onclick=()=>{ $('review-search').value='';filter(target[0]) };
    }
    for(const input of all('input[type=search]'))input.oninput=()=>{
      all('tbody tr').forEach(row=>row.hidden=!norm(row.textContent).includes(norm(input.value)));
    };
    window.lucide?.createIcons();
    renderer.paint();
    window.scrollTo(0,0);
  }
  function filter(preferred){
    const query=norm($('review-search').value);
    picker.replaceChildren();
    const groups=new Map();
    for(const [key,text] of index){
      if(!text.includes(query))continue;
      const p=pages[key];
      if(!groups.has(p.category)){
        const g=document.createElement('optgroup');g.label=p.category;groups.set(p.category,g);picker.append(g);
      }
      groups.get(p.category).append(new Option(p.title,key));
    }
    if(!picker.options.length){$('review-info').textContent='نتیجه‌ای پیدا نشد';return}
    const match=Array.from(picker.options).find(o=>o.value===preferred);
    show(match?.value||picker.options[0].value);
  }
  function move(step){
    const n=picker.options.length;
    if(n)show(picker.options[(picker.selectedIndex+step+n)%n].value);
  }
  $('review-prev').onclick=()=>move(-1);
  $('review-next').onclick=()=>move(1);
  $('review-b').onclick=()=>{lab=!lab;renderer.paint()};
  $('review-search').oninput=()=>filter(current);
  picker.onchange=()=>show(picker.value);
  window.addEventListener('resize',renderer.refresh);
  filter('ui_enterprise_home');
})();
