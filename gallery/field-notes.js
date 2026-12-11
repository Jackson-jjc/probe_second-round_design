/* Research records are read from the current browser. No research file is uploaded. */
(() => {
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function checkedNotes(record) {
    if (record?.session !== 'R1-P01') throw new Error('Unexpected participant');
    return [3, 4].map(number => {
      const rows = record.notes?.['image' + number];
      if (!Array.isArray(rows) || !rows.length || !rows.every(row =>
        Array.isArray(row) && row.length === 4 && row.every(cell => typeof cell === 'string'))) {
        throw new Error('Invalid note sheet');
      }
      return {number, rows};
    });
  }

  // These references last only while the page is open, including switches between worktable tabs.
  let active = null;
  let localPhotos = new Map();

  class FieldNotes extends HTMLElement {
    connectedCallback() {
      if (this.childElementCount) return;
      const embedded = document.getElementById('local-study-record');
      if (embedded && location.protocol === 'file:' && !active) {
        const record = JSON.parse(embedded.textContent);
        active = checkedNotes(record);
        localPhotos = new Map(Object.entries(record.photoURLs).filter(([, url]) => new URL(url).protocol === 'file:'));
      }
      if (active) this.showNotes();
      else this.showPicker();
    }

    showPicker() {
      const heading = el('h4', 'Interview notes · Research team');
      const label = el('label', 'Open the local P01 research file');
      const input = el('input');
      input.type = 'file';
      input.accept = '.json,.jpg,.jpeg';
      input.multiple = true;
      const hint = el('p', 'Select P01-数据.json to read the Chinese notes in this section. To include the handwritten sheets, also select 图3.jpg and 图4.jpg. Files stay in this tab.', 'result-note');
      const status = el('p');
      status.setAttribute('role','status');
      input.addEventListener('change', async () => {
        const files = Array.from(input.files);
        try {
          const json = files.find(file => file.name.toLowerCase().endsWith('.json'));
          if (!json && !active) throw new Error('Select the P01 JSON record first.');
          if (json) active = checkedNotes(JSON.parse((await json.text()).replace(/^\uFEFF/,'')));
          this.addPhotos(files);
          this.showNotes();
        } catch {
          status.textContent = 'Could not read a P01 record. Choose P01-数据.json from the research folder.';
        }
      });
      label.append(input);
      this.replaceChildren(heading, hint, label, status);
    }

    addPhotos(files) {
      for (const number of [3,4]) {
        const photo = files.find(file => ['图' + number + '.jpg','图' + number + '.jpeg'].includes(file.name.toLowerCase()));
        if (!photo) continue;
        const old = localPhotos.get(String(number));
        if (old?.startsWith('blob:')) URL.revokeObjectURL(old);
        localPhotos.set(String(number),URL.createObjectURL(photo));
      }
    }

    showNotes() {
      const out = el('div');
      out.lang = 'zh-CN';
      out.append(el('p', '中文核对稿。以下按纸面顺序保留手写文字、勾选、边注和划改。〔〕表示暂读。请按编号校正，确认后再译为英文。'));
      if (localPhotos.size !== 2) {
        const label = el('label','添加图 3、图 4 的整页原照（可选）');
        const input = el('input');
        input.type = 'file'; input.accept = '.jpg,.jpeg'; input.multiple = true;
        input.addEventListener('change', () => { this.addPhotos(Array.from(input.files)); this.showNotes(); });
        label.append(input); out.append(label);
      }
      for (const {number, rows} of active) {
        const title = number === 3 ? '图 3 · 访谈现场记录' : '图 4 · 反馈与最终核对';
        const sheet = el('details',undefined,'sheet');
        sheet.open = true;
        sheet.append(el('summary', title + ' · ' + rows.length + ' 条'));
        const photoURL = localPhotos.get(String(number));
        if (photoURL) {
          const photo = el('details');
          const scan = el('img');
          scan.alt = title + '手写整页，可打开大图'; scan.loading = 'lazy'; scan.src = photoURL;
          const fullSize = el('a'); fullSize.href = photoURL; fullSize.target = '_blank'; fullSize.rel = 'noopener';
          fullSize.append(scan);
          photo.append(el('summary','对照手写整页'), fullSize);
          sheet.append(photo);
        }
        const list = el('ol', undefined, 'note-list');
        rows.forEach(([place, activity, reading, comment], index) => {
          const row = el('li');
          const id = number + '-' + String(index+1).padStart(2,'0');
          row.append(el('small', id + '　' + place + '　·　' + activity),
            el('p', reading, 'note-body'), el('small', '核对说明　' + comment));
          list.append(row);
        });
        sheet.append(list); out.append(sheet);
      }
      this.replaceChildren(el('h4','Interview notes · P01'),out);
    }
  }
  customElements.define('probe-field-notes', FieldNotes);
})();
