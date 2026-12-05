import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { Canvas, Circle, FabricImage, FabricObject, IText, Line, PencilBrush, Point, Rect, Triangle } from 'fabric';
import { openDB, IDBPDatabase } from 'idb';

type SavedProject = { json: string; width: number; height: number };

@Component({
  selector: 'app-root',
  imports: [],
  template: `
    <main class="app-shell" dir="rtl">
      <header class="topbar">
        <div class="brand"><div class="brand-mark">L</div><div><strong>La Luna</strong><small>استوديو التصميم</small></div></div>
        <div class="project-name"><span class="status-dot"></span><span>تصميم بدون عنوان</span><span class="save-state">{{ saveState }}</span></div>
        <div class="top-actions">
          <button class="icon-button" aria-label="تراجع" title="تراجع" (click)="undo()" [disabled]="historyIndex <= 0">↶</button>
          <button class="icon-button" aria-label="إعادة" title="إعادة" (click)="redo()" [disabled]="historyIndex >= history.length - 1">↷</button>
          <span class="divider"></span>
          <select aria-label="مقاس التصميم" (change)="changeSize($event)"><option value="square">منشور مربع · 1080 × 1080</option><option value="story">قصة · 1080 × 1920</option></select>
          <button class="export-button" (click)="exportPng()"><span>↓</span> تصدير PNG</button>
        </div>
      </header>

      <section class="workspace">
        <aside class="tool-panel panel">
          <div class="panel-heading"><span>الأدوات</span><span class="subtle">01 — 06</span></div>
          <button class="tool-item active" (click)="selectTool('select')"><span class="tool-icon">⌖</span><span><b>تحديد</b><small>تحريك وتعديل العناصر</small></span><kbd>V</kbd></button>
          <button class="tool-item" (click)="addText('عنوان جديد','heading')"><span class="tool-icon">T</span><span><b>إضافة نص</b><small>عنوان أو نص عادي</small></span><kbd>T</kbd></button>
          <button class="tool-item" (click)="addShape('rect')"><span class="tool-icon">▱</span><span><b>مستطيل</b><small>عنصر هندسي</small></span></button>
          <button class="tool-item" (click)="addShape('circle')"><span class="tool-icon">◯</span><span><b>دائرة</b><small>عنصر هندسي</small></span></button>
          <button class="tool-item" (click)="addShape('line')"><span class="tool-icon">╱</span><span><b>خط وسهم</b><small>رسم خط أو سهم</small></span></button>
          <button class="tool-item" [class.active]="drawing" (click)="toggleDrawing()"><span class="tool-icon">〰</span><span><b>رسم حر</b><small>ارسم على لوحة التصميم</small></span></button>
          <button class="tool-item" (click)="imageInput.click()"><span class="tool-icon">▧</span><span><b>تحميل صورة</b><small>من جهازك فقط</small></span></button>
          <input #imageInput type="file" accept="image/*" hidden (change)="addImage($event)">
          <div class="panel-heading assets-heading"><span>عناصر La Luna</span><span class="sample-tag">عينة</span></div>
          <div class="asset-card" (click)="addLogo()" tabindex="0" role="button"><div class="asset-preview"><span class="moon">☾</span> LA LUNA</div><div><b>شعار نصي</b><small>عنصر تجريبي قابل للاستبدال</small></div><span class="add-mark">+</span></div>
          <div class="asset-card" (click)="addStar()" tabindex="0" role="button"><div class="star-preview">✳</div><div><b>زخرفة لونا</b><small>SVG تجريبية شفافة</small></div><span class="add-mark">+</span></div>
          <div class="panel-footer"><span class="footer-orbit">◌</span><span>ملفاتك تبقى على جهازك</span></div>
        </aside>

        <section class="stage">
          <div class="stage-meta"><div><span class="eyebrow">مساحة العمل</span><strong>{{ width }} × {{ height }} <small>px</small></strong></div><div class="zoom-controls"><button aria-label="تصغير" (click)="zoom(-0.1)">−</button><span>{{ (zoomLevel * 100).toFixed(0) }}%</span><button aria-label="تكبير" (click)="zoom(0.1)">+</button><button aria-label="ملاءمة الشاشة" title="ملاءمة الشاشة" (click)="fitCanvas()">⤢</button></div></div>
          <div class="canvas-area" #stage (wheel)="wheelZoom($event)"><div class="canvas-wrap" [style.width.px]="displayWidth" [style.height.px]="displayHeight"><canvas #canvasEl></canvas></div></div>
          <div class="stage-bottom"><span><i class="live-dot"></i> جاهز للتصميم</span><span>اسحب العناصر لتغيير موضعها</span></div>
        </section>

        <aside class="right-panel">
          <section class="panel properties-panel"><div class="panel-heading"><span>الخصائص</span><span class="subtle">{{ selected ? 'العنصر المحدد' : 'لوحة التصميم' }}</span></div>
            @if (selected) {
              <label class="field-label">النص</label><textarea rows="2" [value]="selectedText" (input)="updateText($event)" placeholder="اكتب النص هنا"></textarea>
              <label class="field-label">لون العنصر</label><div class="color-row"><input type="color" [value]="selectedColor" (input)="updateColor($event)"><span>{{ selectedColor }}</span><button (click)="updateColorValue('#d9b574')">ذهبي</button></div>
              @if (isTextSelected) {<label class="field-label">حجم الخط <b>{{ selectedFontSize }} px</b></label><input class="range" type="range" min="16" max="100" [value]="selectedFontSize" (input)="updateFontSize($event)"><label class="field-label">نوع الخط</label><select class="wide-select" (change)="updateFont($event)"><option value="Tahoma">Tahoma — احتياطي محلي</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option></select><div class="align-row"><button aria-label="محاذاة يمين" (click)="alignText('right')">≡</button><button aria-label="توسيط" (click)="alignText('center')">☰</button><button aria-label="محاذاة يسار" (click)="alignText('left')">≡</button><button [class.active]="isBold" (click)="toggleBold()"><b>B</b></button></div>}
              <label class="field-label">الشفافية <b>{{ (selectedOpacity * 100).toFixed(0) }}%</b></label><input class="range" type="range" min="0.1" max="1" step="0.05" [value]="selectedOpacity" (input)="updateOpacity($event)">
              <div class="field-label">الموضع <span class="subtle">بكسل</span></div><div class="position-row"><label>X<input type="number" [value]="selected.left || 0" (change)="updatePosition('left',$event)"></label><label>Y<input type="number" [value]="selected.top || 0" (change)="updatePosition('top',$event)"></label></div>
              <button class="delete-button" (click)="deleteSelected()">⌫ <span>حذف العنصر</span></button>
            } @else {
              <div class="empty-inspector"><div>✳</div><b>ابدأ بتصميمك</b><p>اختر عنصراً على اللوحة لتعديل خصائصه، أو أضف نصاً وشكلاً من الأدوات.</p></div>
              <label class="field-label">خلفية التصميم</label><div class="swatches"><button style="--swatch:#fffaf1" aria-label="خلفية عاجية" (click)="setBackground('#fffaf1')"></button><button style="--swatch:#f2e7d5" aria-label="خلفية رملية" (click)="setBackground('#f2e7d5')"></button><button style="--swatch:#20211f" aria-label="خلفية داكنة" (click)="setBackground('#20211f')"></button><button style="--swatch:#e5bfc4" aria-label="خلفية وردية" (click)="setBackground('#e5bfc4')"></button><input type="color" aria-label="لون خلفية مخصص" (input)="setBackgroundInput($event)"></div>
              <div class="hint-box"><span>✦</span><p>كل عنصر في تصميمك قابل للتحريك والتعديل. جرّب إضافة نص للبدء.</p></div>
            }
          </section>
          <section class="panel layers-panel"><div class="panel-heading"><span>الطبقات</span><span class="layer-count">{{ layers.length }}</span></div>@if (layers.length) {<div class="layers-list">@for (item of layers; track item.id) {<div class="layer-row" [class.selected-layer]="item.object === selected" (click)="selectLayer(item.object)"><span class="layer-thumb">{{ item.kind }}</span><span class="layer-name">{{ item.name }}</span><button aria-label="تقديم للأمام" title="تقديم للأمام" (click)="$event.stopPropagation();moveLayer(item.object, true)">↑</button><button aria-label="إرسال للخلف" title="إرسال للخلف" (click)="$event.stopPropagation();moveLayer(item.object, false)">↓</button><button [attr.aria-label]="item.object.visible ? 'إخفاء' : 'إظهار'" (click)="$event.stopPropagation();toggleVisible(item.object)">{{ item.object.visible ? '◉' : '○' }}</button><button [attr.aria-label]="item.object.selectable ? 'قفل' : 'فتح'" (click)="$event.stopPropagation();toggleLock(item.object)">{{ item.object.selectable ? '◇' : '◆' }}</button></div>}</div>} @else {<p class="empty-layers">ستظهر العناصر التي تضيفها هنا</p>}</section>
        </aside>
      </section>
      @if (notice) {<div class="toast" role="status">{{ notice }}</div>}
    </main>
  `,
  styleUrl: './app.css',
})
export class App implements AfterViewInit, OnDestroy {
  @ViewChild('canvasEl') canvasEl!: ElementRef<HTMLCanvasElement>;
  @ViewChild('stage') stage!: ElementRef<HTMLElement>;
  canvas!: Canvas;
  width = 1080;
  height = 1080;
  zoomLevel = 0.43;
  displayWidth = 464;
  displayHeight = 464;
  saveState = 'حُفظ محلياً';
  selected: FabricObject | null = null;
  selectedText = '';
  selectedColor = '#24231f';
  selectedFontSize = 32;
  selectedOpacity = 1;
  isTextSelected = false;
  get isBold() { return this.selected instanceof IText && this.selected.fontWeight === 'bold'; }
  drawing = false;
  notice = '';
  layers: { id: number; object: FabricObject; kind: string; name: string }[] = [];
  history: string[] = [];
  historyIndex = -1;
  private db?: IDBPDatabase;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private noticeTimer?: ReturnType<typeof setTimeout>;
  private restoring = false;
  private snapGuides: Line[] = [];
  private resizeObserver?: ResizeObserver;
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? this.redo() : this.undo(); }
    if (event.ctrlKey && event.key.toLowerCase() === 'y') { event.preventDefault(); this.redo(); }
    if (event.key === 'Delete' && this.selected && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) this.deleteSelected();
  };

  async ngAfterViewInit() {
    this.canvas = new Canvas(this.canvasEl.nativeElement, { width: this.width, height: this.height, backgroundColor: '#fffaf1', selection: true, preserveObjectStacking: true });
    this.canvas.on('selection:created', () => this.syncSelection());
    this.canvas.on('selection:updated', () => this.syncSelection());
    this.canvas.on('selection:cleared', () => { this.selected = null; this.syncLayers(); });
    this.canvas.on('object:modified', () => this.changed());
    this.canvas.on('object:moving', (event) => this.snapObject(event.target));
    this.canvas.on('mouse:up', () => this.clearSnapGuides());
    this.canvas.on('path:created', () => this.changed());
    window.addEventListener('keydown', this.onKeyDown);
    this.resizeObserver = new ResizeObserver(() => this.fitCanvas());
    this.resizeObserver.observe(this.stage.nativeElement);
    this.fitCanvas();
    try { this.db = await openDB('la-luna-editor', 1, { upgrade(db) { db.createObjectStore('project'); } }); const saved = await this.db.get('project', 'current') as SavedProject | undefined; if (saved) { this.restoring = true; this.width = saved.width; this.height = saved.height; this.canvas.setDimensions({ width: this.width, height: this.height }); await this.canvas.loadFromJSON(saved.json); this.canvas.renderAll(); this.restoring = false; this.changed(); this.saveState = 'تمت الاستعادة'; } else this.changed(); }
    catch { this.restoring = false; this.toast('تعذر فتح التخزين المحلي. سيبقى تصميمك متاحاً في هذه الجلسة.'); }
  }

  ngOnDestroy() { window.removeEventListener('keydown', this.onKeyDown); this.resizeObserver?.disconnect(); clearTimeout(this.saveTimer); clearTimeout(this.noticeTimer); this.canvas?.dispose(); this.db?.close(); }

  fitCanvas() { if (!this.stage) return; const box = this.stage.nativeElement.getBoundingClientRect(); this.zoomLevel = Math.min((box.width - 80) / this.width, (box.height - 100) / this.height, 0.72); this.setDisplaySize(); }
  zoom(delta: number) { this.zoomLevel = Math.max(0.15, Math.min(1.2, this.zoomLevel + delta)); this.setDisplaySize(); }
  wheelZoom(event: WheelEvent) { if (event.ctrlKey) { event.preventDefault(); this.zoom(event.deltaY < 0 ? 0.05 : -0.05); } }
  private setDisplaySize() { this.displayWidth = Math.round(this.width * this.zoomLevel); this.displayHeight = Math.round(this.height * this.zoomLevel); }
  changeSize(event: Event) { const story = (event.target as HTMLSelectElement).value === 'story'; this.width = 1080; this.height = story ? 1920 : 1080; this.canvas.setDimensions({ width: this.width, height: this.height }); this.fitCanvas(); this.changed(); }
  selectTool(_tool: string) { this.canvas.isDrawingMode = false; this.drawing = false; this.canvas.selection = true; }
  addText(text: string, style: 'heading' | 'body' = 'body') { const obj = new IText(text, { left: this.width / 2 - 180, top: this.height / 2 - 30, width: 360, fontFamily: 'Tahoma', fontSize: style === 'heading' ? 64 : 32, fontWeight: style === 'heading' ? 'bold' : 'normal', fill: '#292722', textAlign: 'center', direction: 'rtl', originX: 'left', originY: 'top' }); this.canvas.add(obj); this.canvas.setActiveObject(obj); this.canvas.requestRenderAll(); this.changed(); }
  addShape(shape: string) { let object: FabricObject; if (shape === 'circle') object = new Circle({ radius: 90, fill: '#d9b574', left: this.width / 2 - 90, top: this.height / 2 - 90 }); else if (shape === 'line') { const line = new Line([0, 0, 220, 0], { stroke: '#292722', strokeWidth: 6, left: this.width / 2 - 110, top: this.height / 2 }); this.canvas.add(line); const arrow = new Triangle({ width: 22, height: 24, fill: '#292722', angle: 90, left: this.width / 2 + 95, top: this.height / 2 - 11 }); this.canvas.add(arrow); this.canvas.setActiveObject(line); this.changed(); return; } else object = new Rect({ width: 250, height: 150, rx: 12, ry: 12, fill: '#d9b574', left: this.width / 2 - 125, top: this.height / 2 - 75 }); this.canvas.add(object); this.canvas.setActiveObject(object); this.canvas.requestRenderAll(); this.changed(); }
  toggleDrawing() { this.drawing = !this.drawing; this.canvas.isDrawingMode = this.drawing; this.canvas.selection = !this.drawing; if (this.drawing) { this.canvas.freeDrawingBrush = new PencilBrush(this.canvas); this.canvas.freeDrawingBrush.width = 8; this.canvas.freeDrawingBrush.color = '#a98148'; } }
  async addImage(event: Event) { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return; if (file.size > 12 * 1024 * 1024) { this.toast('الصورة كبيرة جداً. صغّرها إلى أقل من 12 ميغابايت قبل الإضافة.'); input.value = ''; return; } try { const src = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as string); reader.onerror = reject; reader.readAsDataURL(file); }); const image = await FabricImage.fromURL(src); const scale = Math.min(500 / (image.width || 1), 500 / (image.height || 1), 1); image.scale(scale); image.set({ left: this.width / 2 - (image.getScaledWidth() / 2), top: this.height / 2 - (image.getScaledHeight() / 2) }); this.canvas.add(image); this.canvas.setActiveObject(image); this.changed(); } catch { this.toast('تعذر تحميل الصورة المحددة.'); } input.value = ''; }
  addLogo() { const logo = new IText('☾ LA LUNA', { left: this.width / 2 - 160, top: this.height / 2 - 35, fontFamily: 'Georgia', fontSize: 48, fill: '#a98148', charSpacing: 150, fontWeight: 'bold' }); this.canvas.add(logo); this.canvas.setActiveObject(logo); this.changed(); }
  addStar() { const star = new IText('✳', { left: this.width / 2 - 60, top: this.height / 2 - 80, fontSize: 120, fill: '#d9b574', fontFamily: 'Arial' }); this.canvas.add(star); this.canvas.setActiveObject(star); this.changed(); }
  setBackground(color: string) { this.canvas.backgroundColor = color; this.canvas.requestRenderAll(); this.changed(); }
  setBackgroundInput(event: Event) { this.setBackground((event.target as HTMLInputElement).value); }
  exportPng() { try { const url = this.canvas.toDataURL({ format: 'png', multiplier: 1 }); const a = document.createElement('a'); a.href = url; a.download = 'la-luna-design.png'; a.click(); } catch { this.toast('تعذر تصدير الصورة. تحقق من مساحة الذاكرة المتاحة.'); } }
  undo() { if (this.historyIndex <= 0) return; this.historyIndex--; void this.restoreHistory(); }
  redo() { if (this.historyIndex >= this.history.length - 1) return; this.historyIndex++; void this.restoreHistory(); }
  private async restoreHistory() { this.restoring = true; await this.canvas.loadFromJSON(this.history[this.historyIndex]); this.canvas.renderAll(); this.restoring = false; this.syncLayers(); this.scheduleSave(); }
  private changed(record = true) { if (!this.canvas || this.restoring) return; this.syncLayers(); if (record) { const json = JSON.stringify(this.canvas.toJSON()); if (this.history[this.historyIndex] !== json) { this.history = this.history.slice(0, this.historyIndex + 1); this.history.push(json); if (this.history.length > 50) this.history.shift(); this.historyIndex = this.history.length - 1; } } this.scheduleSave(); }
  private scheduleSave() { clearTimeout(this.saveTimer); this.saveState = 'جارٍ الحفظ…'; this.saveTimer = setTimeout(async () => { try { if (!this.db) this.db = await openDB('la-luna-editor', 1, { upgrade(db) { db.createObjectStore('project'); } }); const data: SavedProject = { json: JSON.stringify(this.canvas.toJSON()), width: this.width, height: this.height }; await this.db.put('project', data, 'current'); this.saveState = 'حُفظ محلياً'; } catch { this.saveState = 'تعذر الحفظ'; this.toast('تعذر الحفظ المحلي، ربما امتلأت مساحة المتصفح. صغّر الصور وصدّر عملك الآن.'); } }, 500); }
  private syncLayers() { this.layers = [...this.canvas.getObjects()].reverse().map((object, index) => ({ id: index, object, kind: object.type === 'i-text' ? 'T' : object.type === 'image' ? '▧' : object.type === 'path' ? '〰' : '◇', name: object.type === 'i-text' ? (object as IText).text.slice(0, 22) || 'نص' : object.type === 'image' ? 'صورة' : object.type === 'path' ? 'رسم حر' : 'شكل' })); }
  private snapObject(object?: FabricObject) {
    if (!object) return;
    this.clearSnapGuides();
    const center = object.getCenterPoint();
    const tolerance = 18;
    const snapX = Math.abs(center.x - this.width / 2) < tolerance;
    const snapY = Math.abs(center.y - this.height / 2) < tolerance;
    if (snapX) object.setPositionByOrigin(new Point(this.width / 2, center.y), 'center', 'center');
    if (snapY) object.setPositionByOrigin(new Point(snapX ? this.width / 2 : center.x, this.height / 2), 'center', 'center');
    if (snapX) this.snapGuides.push(new Line([this.width / 2, 0, this.width / 2, this.height], { stroke: '#bc9a60', strokeWidth: 1, selectable: false, evented: false, excludeFromExport: true }));
    if (snapY) this.snapGuides.push(new Line([0, this.height / 2, this.width, this.height / 2], { stroke: '#bc9a60', strokeWidth: 1, selectable: false, evented: false, excludeFromExport: true }));
    this.snapGuides.forEach(guide => this.canvas.add(guide));
    object.setCoords();
    this.canvas.requestRenderAll();
  }
  private clearSnapGuides() { if (!this.snapGuides.length) return; this.canvas.remove(...this.snapGuides); this.snapGuides = []; this.canvas.requestRenderAll(); }
  private syncSelection() { this.selected = this.canvas.getActiveObject() || null; this.selectedText = this.selected instanceof IText ? this.selected.text : ''; this.isTextSelected = this.selected instanceof IText; this.selectedColor = String(this.selected?.get('fill') || '#24231f'); this.selectedFontSize = Number(this.selected?.get('fontSize') || 32); this.selectedOpacity = Number(this.selected?.opacity ?? 1); this.syncLayers(); }
  selectLayer(object: FabricObject) { this.canvas.setActiveObject(object); this.canvas.requestRenderAll(); this.syncSelection(); }
  updateText(event: Event) { if (this.selected instanceof IText) { this.selected.set('text', (event.target as HTMLTextAreaElement).value); this.canvas.requestRenderAll(); this.changed(); } }
  updateColor(event: Event) { this.updateColorValue((event.target as HTMLInputElement).value); }
  updateColorValue(color: string) { if (this.selected) { this.selected.set('fill', color); this.selectedColor = color; this.canvas.requestRenderAll(); this.changed(); } }
  updateFontSize(event: Event) { if (this.selected instanceof IText) { this.selected.set('fontSize', Number((event.target as HTMLInputElement).value)); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); } }
  updateFont(event: Event) { if (this.selected instanceof IText) { this.selected.set('fontFamily', (event.target as HTMLSelectElement).value); this.canvas.requestRenderAll(); this.changed(); } }
  updateOpacity(event: Event) { if (this.selected) { this.selected.set('opacity', Number((event.target as HTMLInputElement).value)); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); } }
  updatePosition(key: 'left' | 'top', event: Event) { if (this.selected) { this.selected.set(key, Number((event.target as HTMLInputElement).value)); this.selected.setCoords(); this.canvas.requestRenderAll(); this.changed(); } }
  alignText(align: string) { if (this.selected instanceof IText) { this.selected.set('textAlign', align); this.canvas.requestRenderAll(); this.changed(); } }
  toggleBold() { if (this.selected instanceof IText) { this.selected.set('fontWeight', this.selected.fontWeight === 'bold' ? 'normal' : 'bold'); this.canvas.requestRenderAll(); this.changed(); } }
  toggleVisible(object: FabricObject) { object.set('visible', !object.visible); this.canvas.requestRenderAll(); this.changed(); }
  moveLayer(object: FabricObject, forward: boolean) { forward ? this.canvas.bringObjectForward(object) : this.canvas.sendObjectBackwards(object); this.canvas.requestRenderAll(); this.changed(); }
  toggleLock(object: FabricObject) { const locked = object.selectable; object.set({ selectable: !locked, evented: !locked, lockMovementX: locked, lockMovementY: locked }); if (locked && this.selected === object) { this.canvas.discardActiveObject(); this.selected = null; } this.canvas.requestRenderAll(); this.changed(); }
  deleteSelected() { if (!this.selected) return; this.canvas.remove(this.selected); this.selected = null; this.canvas.discardActiveObject(); this.canvas.requestRenderAll(); this.changed(); }
  private toast(message: string) { this.notice = message; clearTimeout(this.noticeTimer); this.noticeTimer = setTimeout(() => this.notice = '', 4200); }
}
