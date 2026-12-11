/* Local research files are rendered in memory for this browser tab. */
(() => {
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function recordsFrom(data) {
    const records = data.records || [data];
    if (!Array.isArray(records) || !records.length) throw new Error('Empty record');
    for (const record of records) {
      if (!/^R1-P\d+$/.test(record.session) || !record.notes ||
          !Object.keys(record.notes).length) throw new Error('Invalid participant');
      for (const [field, rows] of Object.entries(record.notes)) {
        if (!/^image\d+$/.test(field) || !Array.isArray(rows) || !rows.length ||
            !rows.every(row => Array.isArray(row) && row.length === 4 && row.every(x => typeof x === 'string'))) {
          throw new Error('Invalid sheet');
        }
      }
    }
    return records;
  }

  function photo(src, alt) {
    if (typeof src !== 'string' || !/^(?:data:image\/(?:jpeg|webp|png);base64,|blob:)/.test(src)) return null;
    const img = el('img'); img.src = src; img.alt = alt; img.loading = 'lazy';
    return img;
  }

  function originalPhoto(src, alt) {
    const img = photo(src, alt);
    if (!img) return null;
    const detail = el('details'); detail.append(el('summary',alt),img); return detail;
  }

  function caseEvidence(record) {
    const v = record.caseView, images = record.assets || {};
    const section = el('div');
    const wall = el('div',undefined,'result-wall');
    const head = el('div',undefined,'result-heading');
    head.append(el('p',v.title,'result-id'),el('h2','Postcards from the session'),el('p',v.intro));
    const rail = el('div',undefined,'result-line');
    for (const c of v.cards) {
      const f = el('figure',undefined,'result-card');
      const display = el('div',undefined,'research-card-image');
      const img = photo(images[c.asset],c.object+' · '+c.style);
      if (img) display.append(img);
      const cap = el('figcaption'); cap.append(el('strong',c.object),el('span',c.style+' · '+c.probe));
      f.append(display,cap);rail.append(f);
    }
    wall.append(head,rail); section.append(wall);
    const captions = el('div',undefined,'result-columns');
    for (const c of v.cards) {
      const panel = el('article',undefined,'result-panel');
      panel.append(el('h4',c.object+' · postcard caption'));
      if (c.translation) panel.append(el('p',c.translation),el('small','English translation'));
      const quote = el('blockquote',c.original);quote.lang=c.lang;panel.append(quote,el('small',c.credit));captions.append(panel);
    }
    section.append(captions,el('h3','Probe A · Making and design selection'));
    const making=el('div',undefined,'result-columns');
    for(const m of v.making){const f=el('figure',undefined,'result-evidence');const img=photo(images[m.asset],m.text);if(img)f.append(img);f.append(el('figcaption',m.text));making.append(f);}
    section.append(making,el('h3','Probe B · Conversation sheets'));
    for (const r of v.replies) {
      const panel=el('article',undefined,'result-panel result-message');
      panel.append(el('h4',r.object),el('p','Prepared fictional conversation','result-note'),el('p',r.context),
        el('h5',record.session.slice(3)+'’s addressee'),el('p',r.recipient),el('h5',record.session.slice(3)+'’s message · English translation'),el('p',r.translation));
      const quote=el('blockquote',r.original);quote.lang='zh-CN';panel.append(quote);
      if(r.reactions?.length){
        panel.append(el('h5','Reactions on the conversation sheet'));
        const list=el('ul');
        for(const reaction of r.reactions)list.append(el('li',reaction));
        panel.append(list);
      }
      const raw=originalPhoto(images[r.asset],'View the handwritten message');if(raw)panel.append(raw);
      if(r.image){panel.append(el('p',r.imageLabel));const pic=originalPhoto(images[r.image],'View the selected picture');if(pic)panel.append(pic);}
      section.append(panel);
    }
    return section;
  }

  // Keep imported material available when the visitor switches between worktable tabs.
  let records=[];
  const objectURLs=new Map();
  class FieldNotes extends HTMLElement {
    connectedCallback() {
      if (this.childElementCount) return;
      const embedded=document.getElementById('local-study-record');
      if (embedded && location.protocol === 'file:' && !records.length) records=recordsFrom(JSON.parse(embedded.textContent));
      this.render();
    }

    picker() {
      const details=el('details');details.open=!records.length;
      details.append(el('summary','Open research files from this device'));
      const label=el('label','Participant record or supervisor review file');
      const input=el('input');input.type='file';input.accept='.json,.html';input.multiple=true;
      const status=el('p', '', 'result-note');status.setAttribute('role','status');
      input.addEventListener('change',async()=>{
        try{
          const sets=await Promise.all(Array.from(input.files,async file=>{
            let text=(await file.text()).replace(/^\uFEFF/,'');
            if(file.name.toLowerCase().endsWith('.html')){
              const marker='<script type="application/json" id="local-study-record">';
              const start=text.indexOf(marker), end=text.indexOf('</script>',start+marker.length);
              if(start<0||end<0)throw new Error('Missing review record');
              text=text.slice(start+marker.length,end);
            }
            return recordsFrom(JSON.parse(text));
          }));
          const merged=new Map(records.map(r=>[r.session,r]));for(const r of sets.flat())merged.set(r.session,r);
          records=[...merged.values()].sort((a,b)=>a.session.localeCompare(b.session));this.render();
        }catch{status.textContent='Could not read the participant record. Choose a research JSON file or the offline supervisor review HTML.';}
      });
      label.append(input);details.append(el('p','Read the Chinese field notes and accompanying images here. Imported files stay in this tab.','result-note'),label,status);
      return details;
    }

    noteSheet(record, key, rows) {
      const number=key.slice(5);
      const label=record.sheetTitles?.[key] || (number==='3'?'访谈现场记录':'反馈与最终核对');
      const title='图 '+number+' · '+label;
      const sheet=el('details',undefined,'sheet');sheet.open=true;sheet.lang='zh-CN';
      sheet.append(el('summary',title+' · '+rows.length+' 条'));
      const imageKey=record.session+'/'+key;
      const scan=originalPhoto(objectURLs.get(imageKey)||record.photos?.[key],'对照手写照片');
      if(scan)sheet.append(scan);
      else{
        const label=el('label','添加这张手写原照（可选）');const input=el('input');input.type='file';input.accept='image/jpeg,image/png';
        input.addEventListener('change',()=>{const file=input.files[0];if(!file)return;const old=objectURLs.get(imageKey);if(old)URL.revokeObjectURL(old);objectURLs.set(imageKey,URL.createObjectURL(file));this.render();});label.append(input);sheet.append(label);
      }
      const list=el('ol',undefined,'note-list');
      rows.forEach(([place,activity,reading,comment],i)=>{const row=el('li');row.append(el('small',number+'-'+String(i+1).padStart(2,'0')+'　'+place+'　·　'+activity),el('p',reading,'note-body'),el('small','核对说明　'+comment));list.append(row);});
      sheet.append(list);return sheet;
    }

    render() {
      this.replaceChildren(el('h4','Interview notes · Research team'),this.picker());
      for(const r of records){
        const id=r.session.slice(3);
        const participant=el('details',undefined,'research-case');participant.open=true;participant.id='research-'+id.toLowerCase();
        participant.append(el('summary',id+(r.caseView?' · Artworks, replies and Chinese field notes':' · Chinese field notes')));
        if(r.caseView)participant.append(caseEvidence(r));
        const heading=el('h4',id+' 访谈笔记 · 中文核对稿');heading.lang='zh-CN';participant.append(heading);
        const intro=el('p','按纸面位置保留速记、勾选、边注和划改。〔〕内为暂读，待核实后再译为英文。');intro.lang='zh-CN';participant.append(intro);
        for(const [key,rows] of Object.entries(r.notes))participant.append(this.noteSheet(r,key,rows));
        this.append(participant);
      }
    }
  }
  customElements.define('probe-field-notes',FieldNotes);
})();
