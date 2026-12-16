import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, OnDestroy, Optional, ViewChild } from '@angular/core';
import { ActiveSelection, Canvas, Circle, FabricImage, FabricObject, Gradient, Group, IText, Line, PencilBrush, Point, Rect, Shadow, Triangle, filters, loadSVGFromString, util } from 'fabric';
import { openDB, IDBPDatabase } from 'idb';

type SavedProject = { json: string; width: number; height: number };
type ProjectRecord = SavedProject & { id: string; name: string; updatedAt: number };
type BrandKit = { id: string; name: string; color: string; logo?: string };
type HistorySnapshot = { json: string; width: number; height: number };
type LaLunaObject = FabricObject & { laLunaRole?: string; laLunaName?: string; laLunaBaseFontSize?: number; laLunaBaseFontWeight?: string | number };

FabricObject.customProperties = [...new Set([...FabricObject.customProperties, 'laLunaRole', 'laLunaName', 'laLunaBaseFontSize', 'laLunaBaseFontWeight'])];

@Component({
  selector: 'app-root',
  imports: [],
  template: `
    <main class="app-shell" dir="rtl">
      <header class="topbar">
        <div class="brand"><div class="brand-mark">L</div><div><strong>Linda</strong><small>استوديو التصميم</small></div></div>
        <div class="project-name"><span class="status-dot"></span><span>تصميم بدون عنوان</span><span class="save-state">{{ saveState }}</span></div>
        <div class="top-actions">
          <button class="assistant-toggle" [class.active]="assistantOpen" (click)="assistantOpen = !assistantOpen" [attr.aria-expanded]="assistantOpen" aria-controls="ai-assistant-panel"><span>✦</span> المساعد الذكي</button>
          <button class="icon-button" (click)="toggleTheme()" [attr.aria-label]="lightMode ? 'الوضع الداكن' : 'الوضع الفاتح'" [title]="lightMode ? 'الوضع الداكن' : 'الوضع الفاتح'">{{ lightMode ? '☾' : '☼' }}</button>
          <button class="icon-button" aria-label="معاينة التصميم" title="معاينة التصميم" (click)="previewMode = !previewMode">{{ previewMode ? '✎' : '▣' }}</button>
          <button class="icon-button" aria-label="تراجع" title="تراجع" (click)="undo()" [disabled]="historyIndex <= 0">↶</button>
          <button class="icon-button" aria-label="إعادة" title="إعادة" (click)="redo()" [disabled]="historyIndex >= history.length - 1">↷</button>
          <button class="icon-button" (click)="saveProjectCopy()" title="حفظ نسخة" aria-label="حفظ نسخة">نسخة</button><button class="icon-button" (click)="openProjectPicker()" title="فتح تصميم" aria-label="فتح تصميم">فتح</button><button class="icon-button" (click)="resetCanvas()" title="إعادة ضبط التصميم" aria-label="إعادة ضبط التصميم">جديد</button>
          <span class="divider"></span>
              <select aria-label="مقاس التصميم" (change)="changeSize($event)"><option value="square">إنستغرام · منشور مربع 1080 × 1080</option><option value="portrait">إنستغرام · منشور طولي 1080 × 1350</option><option value="story">إنستغرام / تيك توك · ستوري 1080 × 1920</option><option value="landscape">فيسبوك · منشور أفقي 1200 × 630</option></select>
              <details class="export-menu"><summary class="export-button"><span>↓</span> تصدير <span class="export-caret">⌄</span></summary><div class="export-options"><label>المقاس<select aria-label="مقاس التصدير" [value]="exportPreset" (change)="exportPreset = $any($event.target).value"><option value="current">الحجم الحالي</option><option value="instagram">منشور إنستغرام</option><option value="story">قصة / ريلز</option><option value="facebook">منشور فيسبوك</option><option value="2x">دقة عالية 2×</option></select></label><label>الجودة <select aria-label="جودة التصدير" [value]="exportQuality" (change)="exportQuality = +$any($event.target).value"><option value="1">عادية</option><option value="2">عالية</option><option value="3">قصوى</option></select></label><button (click)="exportPng()">تنزيل PNG</button><button (click)="exportBatch()">تصدير كل المقاسات</button><button (click)="shareForReview()">مشاركة للمعاينة</button><button (click)="exportTransparentPng()">PNG شفاف</button><button (click)="exportSvg()">SVG</button><button (click)="exportPdf()">PDF</button></div></details>
        </div>
      </header>

      <section class="workspace" [class.tools-collapsed]="toolsCollapsed" [class.properties-collapsed]="propertiesCollapsed">
        <aside class="tool-panel panel" [class.preview-hidden]="previewMode" [class.collapsed-panel]="toolsCollapsed">
          <input #imageInput type="file" accept="image/*" hidden (change)="addImage($event)">
          <input #pdfInput type="file" accept="application/pdf,.pdf" hidden (change)="addPdfPage($event)">
          @if (toolsCollapsed) {
            <nav class="tool-rail" aria-label="اختصارات الأدوات">
              <button class="rail-button" (click)="selectTool('select')" title="تحديد" aria-label="تحديد"><span>⌖</span></button>
              <button class="rail-button" (click)="addText('عنوان جديد','heading')" title="إضافة نص" aria-label="إضافة نص"><span>T</span></button>
              <button class="rail-button" (click)="addShape('rect')" title="مستطيل" aria-label="مستطيل"><span>▱</span></button>
              <button class="rail-button" (click)="addShape('circle')" title="دائرة" aria-label="دائرة"><span>◯</span></button>
              <button class="rail-button" (click)="addShape('line')" title="خط وسهم" aria-label="خط وسهم"><span>╱</span></button>
              <button class="rail-button" [class.active]="drawing" (click)="toggleDrawing()" title="رسم حر" aria-label="رسم حر"><span>〰</span></button>
              @if (drawing) {<label class="rail-color" title="لون الرسم"><input type="color" aria-label="لون الرسم الحر" [value]="drawingColor" (input)="setDrawingColor($event)"></label>}
              <span class="rail-separator" aria-hidden="true"></span>
              <button class="rail-button" (click)="imageInput.click()" title="تحميل صورة" aria-label="تحميل صورة"><span>▧</span></button>
              <button class="rail-button" (click)="pdfInput.click()" title="إضافة صورة من PDF" aria-label="إضافة صورة من PDF"><span class="rail-text">PDF</span></button>
              <button class="rail-expand" aria-label="فتح الأدوات" title="فتح كل الأدوات" (click)="toolsCollapsed = false"><span>🧰</span></button>
            </nav>
          } @else {
          <div class="panel-heading"><span>الأدوات</span><button class="panel-toggle" aria-label="طي الأدوات" title="طي الأدوات" (click)="toolsCollapsed = true">‹</button></div>
          <div class="primary-tools" aria-label="الأدوات الأساسية">
          <button class="tool-item active" (click)="selectTool('select')"><span class="tool-icon">⌖</span><span><b>تحديد</b><small>تحريك وتعديل العناصر</small></span><kbd>V</kbd></button>
          <button class="tool-item" (click)="addText('عنوان جديد','heading')"><span class="tool-icon">T</span><span><b>إضافة نص</b><small>عنوان أو نص عادي</small></span><kbd>T</kbd></button>
          <button class="tool-item" (click)="addShape('rect')"><span class="tool-icon">▱</span><span><b>مستطيل</b><small>عنصر هندسي</small></span></button>
          <button class="tool-item" (click)="addShape('circle')"><span class="tool-icon">◯</span><span><b>دائرة</b><small>عنصر هندسي</small></span></button>
          <button class="tool-item" (click)="addShape('line')"><span class="tool-icon">╱</span><span><b>خط وسهم</b><small>رسم خط أو سهم</small></span></button>
          <button class="tool-item" [class.active]="drawing" (click)="toggleDrawing()"><span class="tool-icon">〰</span><span><b>رسم حر</b><small>ارسم على لوحة التصميم</small></span></button>
          @if (drawing) {<label class="drawing-color"><span>لون الرسم</span><input type="color" aria-label="لون الرسم الحر" [value]="drawingColor" (input)="setDrawingColor($event)"></label><div class="stroke-options" aria-label="سماكة الرسم الحر"><span>سماكة الخط</span><div>@for (size of strokeSizes; track size) {<button [class.active]="drawingStrokeWidth === size" [attr.aria-label]="'سماكة ' + size" [title]="'سماكة ' + size" (click)="setStrokeWidth(size, true)"><i [style.width.px]="size" [style.height.px]="size"></i></button>}</div></div>}
          <button class="tool-item" (click)="imageInput.click()"><span class="tool-icon">▧</span><span><b>تحميل صورة</b><small>من جهازك فقط</small></span></button>
          <button class="tool-item" (click)="pdfInput.click()"><span class="tool-icon">PDF</span><span><b>إضافة صورة من PDF</b><small>استيراد الصفحة الأولى</small></span></button>
          </div>
           <details class="tool-section"><summary><span>عناصر La Luna</span><span class="sample-tag">الهوية</span></summary>
              <div class="asset-card" (click)="addLogo()" tabindex="0" role="button"><div class="asset-preview"><span class="moon">☾</span> LA LUNA</div><div><b>شعار نصي بالهلال</b><small>هلال أصفر واسم أبيض</small></div><span class="add-mark">+</span></div>
            </details>
           <details class="tool-section"><summary><span>قوالب قابلة للتعديل</span><span class="sample-tag">٨ قوالب</span></summary>
             <select class="wide-select template-select" aria-label="اختر قالباً" (change)="applyTemplate($event)"><option value="">اختر قالباً...</option><option value="hiring">إعلان توظيف</option><option value="project">تحديث مشروع</option><option value="opening">قريباً الافتتاح</option><option value="coffee">عرض مقهى</option><option value="sale">عرض وتخفيض</option><option value="event">دعوة فعالية</option><option value="menu">طبق اليوم</option><option value="launch">إطلاق منتج</option></select>
           </details>
            <details class="tool-section" open><summary><span>أنماط وألوان</span><span class="sample-tag">تجربة سريعة</span></summary>
              <div class="palette-row"><button class="palette palette-luna" aria-label="ألوان هوية La Luna" title="هوية La Luna" (click)="applyPalette('luna')"></button><button class="palette palette-citrus" aria-label="ألوان مرجانية وحمضيات" title="مرجاني وحمضيات" (click)="applyPalette('citrus')"></button><button class="palette palette-rose" aria-label="ألوان وردية" title="ألوان وردية" (click)="applyPalette('rose')"></button><button class="palette palette-sand" aria-label="ألوان رملية" title="ألوان رملية" (click)="applyPalette('sand')"></button><button class="palette palette-olive" aria-label="ألوان زيتونية" title="ألوان زيتونية" (click)="applyPalette('olive')"></button><button class="palette palette-night" aria-label="ألوان ليلية" title="ألوان ليلية" (click)="applyPalette('night')"></button></div>
              <div class="palette-caption">أسود · أصفر الهوية · رمادي · أبيض · مرجاني</div>
             <div class="style-row"><button (click)="applyStyle('minimal')">بسيط</button><button (click)="applyStyle('luxury')">فاخر</button><button (click)="applyStyle('playful')">مرح</button></div>
             <div class="custom-palette"><span>لونان مخصصان</span><label><input type="color" aria-label="لون الخلفية المخصص" [value]="customBackground" (input)="customBackground = $any($event.target).value"><span>الخلفية</span></label><label><input type="color" aria-label="لون العناصر المخصص" [value]="customAccent" (input)="customAccent = $any($event.target).value"><span>العناصر</span></label><button (click)="applyCustomPalette()">تطبيق اللونين</button></div>
            <div class="brand-fields"><label class="field-label">هوية العميل</label><input aria-label="اسم النشاط" placeholder="اسم النشاط التجاري" [value]="brandName" (input)="updateBrandName($event)"><input aria-label="لون العلامة التجارية" type="color" [value]="brandColor" (input)="updateBrandColor($event)"><button (click)="addBrandName()">إضافة الاسم للتصميم</button></div>
           </details>
            <details class="tool-section"><summary><span>ملصقات تجريبية</span><span class="sample-tag">عينات</span></summary>
              <div class="sticker-grid"><button (click)="addSticker('citrus')">حمضيات<small>La Luna</small></button><button (click)="addSticker('moon')">هلال لونا<small>La Luna</small></button><button (click)="addSticker('location')">موقع المحل<small>La Luna</small></button></div>
            </details>
            <details class="tool-section"><summary><span>هويات العملاء</span><span class="sample-tag">على جهازك</span></summary>
              <div class="brand-kit-form"><input aria-label="اسم الهوية" placeholder="اسم العميل" [value]="brandKitName" (input)="brandKitName = $any($event.target).value"><input aria-label="لون الهوية" type="color" [value]="brandKitColor" (input)="brandKitColor = $any($event.target).value"><label>إضافة شعار أو صورة<input type="file" accept="image/*" (change)="loadBrandKitLogo($event)"></label><button (click)="saveBrandKit()">حفظ الهوية</button>@for (kit of brandKits; track kit.id) {<div class="brand-kit-row"><button (click)="applyBrandKit(kit)">{{ kit.name }} · {{ kit.color }} <img [src]="kit.logo" [hidden]="!kit.logo" alt=""></button><button aria-label="حذف الهوية" (click)="deleteBrandKit(kit.id)">×</button></div>}</div>
            </details>
          <div class="panel-footer"><span class="footer-orbit">◌</span><span>ملفاتك تبقى على جهازك</span></div>
          }
         </aside>

        <section class="stage" [class.preview-stage]="previewMode">
          <div class="stage-meta"><div><span class="eyebrow">مساحة العمل</span><strong>{{ width }} × {{ height }} <small>px</small></strong></div><div class="zoom-controls"><button aria-label="تصغير" (click)="zoom(-0.1)">−</button><span>{{ (zoomLevel * 100).toFixed(0) }}%</span><button aria-label="تكبير" (click)="zoom(0.1)">+</button><button aria-label="ملاءمة الشاشة" title="ملاءمة الشاشة" (click)="fitCanvas()">⤢</button></div></div>
           <div class="canvas-area" #canvasArea (wheel)="wheelZoom($event)"><div class="canvas-wrap" [style.width.px]="displayWidth" [style.height.px]="displayHeight"><canvas #canvasEl></canvas>@if (safeAreaVisible) {<div class="safe-area-guide" [class.safe-story]="safeAreaKind === 'story'" [class.safe-feed]="safeAreaKind === 'feed'" aria-hidden="true"><span>منطقة آمنة للمنصة</span></div>}</div></div>
          <div class="stage-bottom"><span><i class="live-dot"></i> جاهز للتصميم</span><span>اسحب العناصر لتغيير موضعها</span></div>
          <label class="safe-area-toggle"><input type="checkbox" [checked]="safeAreaVisible" (change)="safeAreaVisible = $any($event.target).checked"> إظهار المنطقة الآمنة</label>
        </section>

          <aside class="right-panel" [class.preview-hidden]="previewMode" [class.collapsed-panel]="propertiesCollapsed">
           @if (propertiesCollapsed) {
             <button class="collapsed-toggle" aria-label="فتح الخصائص" title="فتح الخصائص" (click)="propertiesCollapsed = false"><span>⚙️</span></button>
           } @else {
           <section class="panel properties-panel"><div class="panel-heading"><span>الخصائص</span><span class="subtle">{{ selected ? 'العنصر المحدد' : 'لوحة التصميم' }}</span><button class="panel-toggle" aria-label="طي الخصائص" title="طي الخصائص" (click)="propertiesCollapsed = true">›</button></div>
            @if (selected) {
              <label class="field-label">النص</label><textarea rows="2" [value]="selectedText" (input)="updateText($event)" placeholder="اكتب النص هنا"></textarea>
              <label class="field-label">لون العنصر</label><div class="color-row"><input type="color" [value]="selectedColor" (input)="updateColor($event)"><span>{{ selectedColor }}</span><button (click)="updateColorValue('#d9b574')">ذهبي</button></div>
              @if (isTextSelected) {<label class="field-label">حجم الخط <b>{{ selectedFontSize }} px</b></label><input class="range" type="range" min="16" max="160" [value]="selectedFontSize" (input)="updateFontSize($event)"><label class="field-label">نوع الخط</label><select class="wide-select" [value]="selectedFontFamily" (change)="updateFont($event)"><option value="Kufyan Arabic">Kufyan Arabic Black</option><option value="The Year of Handicrafts">The Year of Handicrafts Regular</option><option value="Cairo">Cairo</option><option value="Alexandria">Alexandria</option><option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic</option></select><div class="align-row"><button aria-label="محاذاة يمين" (click)="alignText('right')">≡</button><button aria-label="توسيط" (click)="alignText('center')">☰</button><button aria-label="محاذاة يسار" (click)="alignText('left')">≡</button><button [class.active]="isBold" (click)="toggleBold()"><b>B</b></button></div><label class="field-label">تباعد الأسطر</label><input class="range" type="range" min="0.8" max="2" step="0.1" [value]="selectedLineHeight" (input)="updateLineHeight($event)"><label class="field-label">حد النص</label><div class="color-row"><input type="color" [value]="selectedStroke" (input)="updateTextStroke($event)"><span>لون الحد</span><input aria-label="سماكة الحد" type="range" min="0" max="12" step="1" [value]="selectedStrokeWidth" (input)="updateTextStrokeWidth($event)"></div><label class="check-row"><input type="checkbox" [checked]="hasTextShadow" (change)="toggleTextShadow($event)"> ظل للنص</label><label class="check-row"><input type="checkbox" [checked]="hasTextBackground" (change)="toggleTextBackground($event)"> خلفية شفافة للنص</label>}
               @if (isImageSelected) {<div class="panel-heading assets-heading"><span>تحرير الصورة</span></div><div class="align-row"><button (click)="rotateSelectedImage(-90)" title="تدوير لليسار">↶ ٩٠°</button><button (click)="rotateSelectedImage(90)" title="تدوير لليمين">↷ ٩٠°</button><button (click)="flipSelectedImage('x')" title="عكس أفقي">↔ عكس</button><button (click)="flipSelectedImage('y')" title="عكس عمودي">↕ عكس</button></div><button class="secondary-button" (click)="fitSelectedImage()">ملاءمة الصورة للكانفاس</button><div class="background-removal"><b>إزالة خلفية الصورة</b><small>اضغطي الزر لمعالجة الصورة وإبقاء العنصر فقط.</small><button class="background-removal-button" [disabled]="backgroundRemovalBusy" (click)="removeSelectedImageBackground()">{{ backgroundRemovalBusy ? backgroundRemovalStatus : '✦ إزالة الخلفية مجاناً' }}</button><small class="ai-note">المعالجة على جهازك في الخلفية. أول مرة فقط تحتاج إنترنت لتنزيل النموذج.</small></div><label class="field-label">تعتيم الصورة <b>{{ (imageBrightness * 100).toFixed(0) }}%</b></label><input class="range" type="range" min="0.25" max="1.5" step="0.05" [value]="imageBrightness" (input)="setImageBrightness($event)"><label class="field-label">Blur / تغبيش الصورة <b>{{ imageBlur }}</b></label><input class="range" type="range" min="0" max="0.2" step="0.01" [value]="imageBlur" (input)="setImageBlur($event)"><label class="field-label">Pixelate / مربعات <b>{{ imagePixelate }}</b></label><input class="range" type="range" min="0" max="40" step="1" [value]="imagePixelate" (input)="setImagePixelate($event)"><button class="secondary-button" (click)="addTextBackdrop()">إضافة طبقة شفافة خلف النص</button>}
              @if (isStrokeSelected) {<div class="stroke-options property-stroke-options"><span>سماكة الخط <b>{{ selectedStrokeWidth }}</b></span><div>@for (size of strokeSizes; track size) {<button [class.active]="selectedStrokeWidth === size" [attr.aria-label]="'سماكة ' + size" [title]="'سماكة ' + size" (click)="setStrokeWidth(size)"><i [style.width.px]="size" [style.height.px]="size"></i></button>}</div></div>}
                @if (isTextSelected || isShapeSelected) {<div class="color-row"><input type="color" aria-label="لون التدرّج الأول" [value]="gradientStart" (input)="gradientStart = $any($event.target).value"><input type="color" aria-label="لون التدرّج الثاني" [value]="gradientEnd" (input)="gradientEnd = $any($event.target).value"><select aria-label="اتجاه التدرّج" (change)="gradientDirection = $any($event.target).value"><option value="horizontal">أفقي</option><option value="vertical">عمودي</option><option value="diagonal">قطري</option></select></div><button class="secondary-button" (click)="applyGradient()">تطبيق التدرّج</button>}
                 @if (isTextSelected) {<button class="secondary-button" (click)="addTextShadowLayer()">✦ إضافة ظل كنص منفصل</button><div class="color-row"><input type="color" aria-label="لون الظل" [value]="shadowColor" (input)="setShadowColor($event)"><span>لون الظل</span></div><label class="field-label">تمويه الظل <b>{{ shadowBlur }}</b></label><input class="range" type="range" min="0" max="40" [value]="shadowBlur" (input)="setShadowValue('blur', $event)"><label class="field-label">إزاحة أفقية <b>{{ shadowX }}</b></label><input class="range" type="range" min="-30" max="30" [value]="shadowX" (input)="setShadowValue('x', $event)"><label class="field-label">إزاحة عمودية <b>{{ shadowY }}</b></label><input class="range" type="range" min="-30" max="30" [value]="shadowY" (input)="setShadowValue('y', $event)">}
               <button class="secondary-button" (click)="duplicateObject(selected)">⧉ نسخ العنصر</button>
              <label class="field-label">الشفافية <b>{{ (selectedOpacity * 100).toFixed(0) }}%</b></label><input class="range" type="range" min="0.1" max="1" step="0.05" [value]="selectedOpacity" (input)="updateOpacity($event)">
              <div class="field-label">الموضع <span class="subtle">بكسل</span></div><div class="position-row"><label>X<input type="number" [value]="selected.left || 0" (change)="updatePosition('left',$event)"></label><label>Y<input type="number" [value]="selected.top || 0" (change)="updatePosition('top',$event)"></label></div><div class="align-row"><button title="محاذاة لليسار" (click)="alignObjects('left')">⇤</button><button title="توسيط أفقي" (click)="alignObjects('centerX')">↔</button><button title="محاذاة لليمين" (click)="alignObjects('right')">⇥</button><button title="توسيط عمودي" (click)="alignObjects('centerY')">↕</button><button title="محاذاة للأعلى" (click)="alignObjects('top')">↑</button><button title="محاذاة للأسفل" (click)="alignObjects('bottom')">↓</button></div><div class="align-row"><button (click)="groupSelection()">تجميع</button><button (click)="ungroupSelection()">فك التجميع</button></div>
              <button class="delete-button" (click)="deleteSelected()">⌫ <span>حذف العنصر</span></button>
            } @else {
               <div class="empty-inspector"><div>✳</div><b>ابدأ بتصميمك</b><p>اختر عنصراً على اللوحة لتعديل خصائصه، أو أضف نصاً وشكلاً من الأدوات.</p></div>
              <label class="field-label">خلفية التصميم</label><div class="swatches"><button style="--swatch:#fffaf1" aria-label="خلفية عاجية" (click)="setBackground('#fffaf1')"></button><button style="--swatch:#f2e7d5" aria-label="خلفية رملية" (click)="setBackground('#f2e7d5')"></button><button style="--swatch:#20211f" aria-label="خلفية داكنة" (click)="setBackground('#20211f')"></button><button style="--swatch:#e5bfc4" aria-label="خلفية وردية" (click)="setBackground('#e5bfc4')"></button><input type="color" aria-label="لون خلفية مخصص" (input)="setBackgroundInput($event)"></div>
               <div class="hint-box"><span>✦</span><p>كل عنصر في تصميمك قابل للتحريك والتعديل. جرّب إضافة نص للبدء.</p></div><div class="color-row"><input type="color" aria-label="لون التدرّج الأول للخلفية" [value]="gradientStart" (input)="gradientStart = $any($event.target).value"><input type="color" aria-label="لون التدرّج الثاني للخلفية" [value]="gradientEnd" (input)="gradientEnd = $any($event.target).value"></div><button class="secondary-button" (click)="applyBackgroundGradient()">تدرّج خلفية التصميم</button>
            }
          </section>
            <section class="panel layers-panel"><div class="panel-heading"><span>الطبقات</span><span class="layer-count">{{ layers.length }}</span><button [disabled]="!layers.length" style="margin-right:auto;padding:5px 8px;border:1px solid #493633;border-radius:5px;background:transparent;color:#d58e83;font-size:10px" (click)="deleteAll()">حذف الكل</button></div>@if (layers.length) {<div class="layers-list">@for (item of layers; track item.id) {<div class="layer-row" [class.selected-layer]="item.object === selected" (click)="selectLayer(item.object)"><span class="layer-thumb">{{ item.kind }}</span><span class="layer-name">{{ item.name }}</span><button aria-label="نسخ الطبقة" title="نسخ الطبقة" (click)="$event.stopPropagation();duplicateObject(item.object)">⧉</button><button aria-label="إعادة تسمية" title="إعادة تسمية" (click)="$event.stopPropagation();renameLayer(item.object)">✎</button><button aria-label="تقديم للأمام" title="تقديم للأمام" (click)="$event.stopPropagation();moveLayer(item.object, true)">↑</button><button aria-label="إرسال للخلف" title="إرسال للخلف" (click)="$event.stopPropagation();moveLayer(item.object, false)">↓</button><button [attr.aria-label]="item.object.visible ? 'إخفاء' : 'إظهار'" (click)="$event.stopPropagation();toggleVisible(item.object)">{{ item.object.visible ? '◉' : '○' }}</button><button [attr.aria-label]="item.object.selectable ? 'قفل' : 'فتح'" (click)="$event.stopPropagation();toggleLock(item.object)">{{ item.object.selectable ? '◇' : '◆' }}</button></div>}</div>} @else {<p class="empty-layers">ستظهر العناصر التي تضيفها هنا</p>}</section>
           }
         </aside>
      </section>
      @if (assistantOpen) {
        <section id="ai-assistant-panel" class="ai-chat-panel" aria-label="المساعد الذكي">
          <header class="ai-chat-header"><div><span class="ai-chat-mark">✦</span><div><b>المساعد الذكي</b><small>محادثتك تبقى منفصلة حسب الوضع</small></div></div><button class="ai-close" aria-label="إغلاق المساعد" (click)="assistantOpen = false">×</button></header>
          <div class="ai-mode-switch" role="group" aria-label="نوع المحادثة"><button [class.active]="aiMode === 'discuss'" (click)="setAIMode('discuss')">ناقش الفكرة</button><button [class.active]="aiMode === 'design'" (click)="setAIMode('design')">أنشئ تصميم</button></div>
          <p class="ai-chat-description">{{ aiMode === 'discuss' ? 'ناقش فكرتك والأسلوب والألوان. هذه المحادثة لا تغيّر اللوحة.' : 'صف التصميم المطلوب وسأضيفه إلى اللوحة بعناصر قابلة للتعديل.' }}</p>
          <div class="ai-chat-messages" aria-live="polite">
            @if (!aiConversations[aiMode].length && !aiBusy) { <div class="ai-chat-empty"><span>✧</span><b>{{ aiMode === 'discuss' ? 'لنطوّر فكرتك معاً' : 'ما التصميم الذي في بالك؟' }}</b><p>{{ aiMode === 'discuss' ? 'ابدأ بوصف فكرتك، وسأقترح لك اتجاهات بصرية مناسبة.' : 'اكتب وصفاً وسأحوّله إلى تصميم قابل للتحرير.' }}</p></div> }
            @for (message of aiConversations[aiMode]; track $index) { <div class="ai-message" [class.user-message]="message.role === 'user'"><b>{{ message.role === 'user' ? 'أنت' : aiMode === 'discuss' ? 'المساعد' : 'ملخص التصميم' }}</b><p>{{ message.text }}</p></div> }
            @if (aiBusy && aiRequestMode === aiMode) { <div class="ai-thinking">{{ aiMode === 'design' ? 'جارٍ إنشاء التصميم والصورة…' : 'جارٍ التفكير…' }}</div> }
          </div>
          <form class="ai-chat-compose" (submit)="$event.preventDefault(); runAIAssistant()">
            <textarea rows="2" aria-label="رسالة للمساعد" [placeholder]="aiMode === 'discuss' ? 'اكتب فكرتك أو سؤالك…' : 'صف التصميم الذي تريد إنشاءه…'" [value]="aiPrompt" (input)="aiPrompt = $any($event.target).value" (keydown)="onAIInputKeydown($event)"></textarea>
            <button type="submit" class="ai-send" [disabled]="aiBusy || !aiPrompt.trim()" [attr.aria-label]="aiMode === 'design' ? 'إنشاء التصميم' : 'إرسال الرسالة'">{{ aiMode === 'design' ? '✦ إنشاء' : 'إرسال ↑' }}</button>
          </form>
          <small class="ai-note">كل وضع له محادثة مستقلة ولا يشارك رسائله مع الوضع الآخر.</small>
          @if (aiBusy) { <button class="ai-cancel" (click)="cancelAIGeneration()">إلغاء الطلب</button> }
        </section>
      }
      @if (whatsNewOpen) {
        <div class="whats-new-backdrop" role="presentation">
          <section class="whats-new-dialog" role="dialog" aria-modal="true" aria-labelledby="whats-new-title" dir="rtl">
            <header><span class="whats-new-mark">✦</span><div><h2 id="whats-new-title">شو الجديد؟</h2><p>أضفنا أدوات جديدة لتسهيل تجهيز تصاميمك ومشاركتها.</p></div><button class="ai-close" aria-label="إغلاق" (click)="dismissWhatsNew()">×</button></header>
            <ul>
              <li><b>مقاسات المنصات</b><span>اختاري مقاس منشور أو ستوري، ويتناسب التصميم معه تلقائياً.</span></li>
              <li><b>هويات العملاء</b><span>احفظي اسم العميل ولونه وشعاره على جهازك لاستخدامهم لاحقاً.</span></li>
              <li><b>المنطقة الآمنة</b><span>أظهري حدوداً إرشادية لتجنّب وضع المحتوى قرب أطراف المنشور.</span></li>
              <li><b>تصدير دفعة واحدة</b><span>نزّلي نسخاً بأربعة مقاسات شائعة مع الحفاظ على تصميمك الأصلي.</span></li>
              <li><b>مشاركة للمعاينة</b><span>أرسلي صورة PNG لصديقك أو عميلك حتى يعطيك رأيه.</span></li>
            </ul>
            <button class="whats-new-dismiss" (click)="dismissWhatsNew()">تمام، ابدأ التصميم</button>
          </section>
        </div>
      }
      @if (notice) {<div class="toast" role="status">{{ notice }}</div>}
    </main>
  `,
})
export class App implements AfterViewInit, OnDestroy {
  constructor(@Optional() private readonly changeDetector?: ChangeDetectorRef) {}
  @ViewChild('canvasEl') canvasEl!: ElementRef<HTMLCanvasElement>;
  @ViewChild('canvasArea') canvasArea!: ElementRef<HTMLElement>;
  canvas!: Canvas;
  width = 1080;
  height = 1080;
  zoomLevel = 1;
  displayWidth = 464;
  displayHeight = 464;
  saveState = 'حُفظ محلياً';
  lightMode = typeof localStorage !== 'undefined' && localStorage.getItem('la-luna-theme') === 'light';
  previewMode = false;
  brandName = typeof localStorage !== 'undefined' ? localStorage.getItem('la-luna-brand-name') || '' : '';
  brandColor = typeof localStorage !== 'undefined' ? localStorage.getItem('la-luna-brand-color') || '#d9b574' : '#d9b574';
  brandKitName = '';
  brandKitColor = '#d9b574';
  brandKitLogo = '';
  brandKits: BrandKit[] = this.readBrandKits();
  whatsNewOpen = typeof localStorage !== 'undefined' && localStorage.getItem('la-luna-whats-new') !== 'social-tools-2026-12';
  safeAreaVisible = false;
  safeAreaKind: 'story' | 'feed' = 'feed';
  private readonly aiDrafts: Record<'discuss' | 'design', string> = { discuss: '', design: '' };
  aiConversations: Record<'discuss' | 'design', { role: 'user' | 'assistant'; text: string }[]> = { discuss: [], design: [] };
  aiMode: 'discuss' | 'design' = 'design';
  assistantOpen = false;
  toolsCollapsed = true;
  propertiesCollapsed = true;
  get aiPrompt() { return this.aiDrafts[this.aiMode]; }
  set aiPrompt(value: string) { this.aiDrafts[this.aiMode] = value; }
  customBackground = '#f2e7d5';
  customAccent = '#d9b574';
  aiBusy = false;
  aiRequestMode?: 'discuss' | 'design';
  private aiAbortController?: AbortController;
  selected: FabricObject | null = null;
  selectedText = '';
  selectedColor = '#24231f';
  selectedFontSize = 32;
  selectedFontFamily = 'The Year of Handicrafts';
  selectedLineHeight = 1.16;
  selectedStroke = '#ffffff';
  selectedStrokeWidth = 0;
  imageBrightness = 1;
   imageBlur = 0;
   imagePixelate = 0;
   gradientStart = '#d9b574';
   gradientEnd = '#6f302b';
   gradientDirection = 'diagonal';
   shadowColor = '#000000';
   shadowBlur = 12;
   shadowX = 2;
   shadowY = 3;
  drawingColor = '#a98148';
  readonly strokeSizes = [2, 4, 8, 14, 22];
  drawingStrokeWidth = 8;
  backgroundRemovalBusy = false;
  backgroundRemovalStatus = 'جارٍ إزالة الخلفية…';
  selectedOpacity = 1;
  isTextSelected = false;
  get hasTextShadow() { return this.selected instanceof IText && !!this.selected.shadow; }
  get hasTextBackground() { return this.selected instanceof IText && this.selected.textBackgroundColor !== ''; }
  get isShapeSelected() { return !!this.selected && !(this.selected instanceof IText) && !(this.selected instanceof FabricImage) && !(this.selected instanceof ActiveSelection) && !(this.selected instanceof Group); }
  get isImageSelected() { return this.selected instanceof FabricImage; }
  get isStrokeSelected() { return !!this.selected && (this.selected instanceof Line || this.selected.type === 'path'); }
  get isBold() { return this.selected instanceof IText && this.selected.fontWeight === 'bold'; }
  drawing = false;
  notice = '';
  layers: { id: number; object: FabricObject; kind: string; name: string }[] = [];
  history: string[] = [];
  historyIndex = -1;
  exportPreset = 'current';
  exportQuality = 1;
  private db?: IDBPDatabase;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private noticeTimer?: ReturnType<typeof setTimeout>;
  private restoring = false;
  private snapGuides: Line[] = [];
  private readonly layerNames = new WeakMap<FabricObject, string>();
  private backgroundWorker?: Worker;
  private resizeObserver?: ResizeObserver;
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? this.redo() : this.undo(); }
    if (event.ctrlKey && event.key.toLowerCase() === 'y') { event.preventDefault(); this.redo(); }
    if (event.key === 'Delete' && this.selected && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) this.deleteSelected();
  };

  async ngAfterViewInit() {
    if (typeof localStorage !== 'undefined') localStorage.removeItem('la-luna-gemini-api-key');
    document.documentElement.classList.toggle('light-theme', this.lightMode);
    await this.loadArabicFonts();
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
    this.resizeObserver.observe(this.canvasArea.nativeElement);
    this.fitCanvas();
    try { this.db = await openDB('la-luna-editor', 1, { upgrade(db) { db.createObjectStore('project'); } }); const saved = await this.db.get('project', 'current') as SavedProject | undefined; if (saved) { this.restoring = true; this.width = saved.width; this.height = saved.height; this.canvas.setDimensions({ width: this.width, height: this.height }); await this.canvas.loadFromJSON(saved.json); this.canvas.renderAll(); this.restoring = false; this.fitCanvas(); this.changed(); this.saveState = 'تمت الاستعادة'; } else this.changed(); }
    catch { this.restoring = false; this.toast('تعذر فتح التخزين المحلي. سيبقى تصميمك متاحاً في هذه الجلسة.'); }
  }

  ngOnDestroy() { window.removeEventListener('keydown', this.onKeyDown); this.resizeObserver?.disconnect(); this.aiAbortController?.abort(); this.backgroundWorker?.terminate(); clearTimeout(this.saveTimer); clearTimeout(this.noticeTimer); this.canvas?.dispose(); this.db?.close(); }

  private async loadArabicFonts() {
    const sample = 'العربية تجربة الخط ١٢٣';
    await Promise.all(['Kufyan Arabic', 'The Year of Handicrafts', 'Cairo', 'Alexandria', 'IBM Plex Sans Arabic'].map(font => document.fonts.load(`64px "${font}"`, sample)));
  }

  fitCanvas() { if (!this.canvasArea) return; const area = this.canvasArea.nativeElement; const style = getComputedStyle(area); const padding = (value: string) => parseFloat(value) || 0; const availableWidth = area.clientWidth - padding(style.paddingLeft) - padding(style.paddingRight); const availableHeight = area.clientHeight - padding(style.paddingTop) - padding(style.paddingBottom); this.zoomLevel = Math.max(0.01, Math.min(1, availableWidth / this.width, availableHeight / this.height)); this.setDisplaySize(); }
  zoom(delta: number) { this.zoomLevel = Math.max(0.15, Math.min(1.2, this.zoomLevel + delta)); this.setDisplaySize(); }
  wheelZoom(event: WheelEvent) { if (event.ctrlKey) { event.preventDefault(); this.zoom(event.deltaY < 0 ? 0.05 : -0.05); } }
  private setDisplaySize() { this.displayWidth = Math.round(this.width * this.zoomLevel); this.displayHeight = Math.round(this.height * this.zoomLevel); if (this.canvas) this.canvas.setDimensions({ width: `${this.displayWidth}px`, height: `${this.displayHeight}px` }, { cssOnly: true }); }
  changeSize(event: Event) { const size = (event.target as HTMLSelectElement).value; const width = size === 'landscape' ? 1200 : 1080; const height = size === 'story' ? 1920 : size === 'portrait' ? 1350 : size === 'landscape' ? 630 : 1080; this.safeAreaKind = size === 'story' ? 'story' : 'feed'; this.resizeDesign(width, height); }
  private resizeDesign(width: number, height: number, record = true) { const oldWidth = this.width; const oldHeight = this.height; const scale = Math.min(width / oldWidth, height / oldHeight); const offsetX = (width - oldWidth * scale) / 2; const offsetY = (height - oldHeight * scale) / 2; for (const object of this.canvas.getObjects()) { object.set({ left: (object.left || 0) * scale + offsetX, top: (object.top || 0) * scale + offsetY, scaleX: (object.scaleX || 1) * scale, scaleY: (object.scaleY || 1) * scale }); object.setCoords(); } this.width = width; this.height = height; this.canvas.setDimensions({ width, height }); this.fitCanvas(); this.canvas.requestRenderAll(); this.changed(record); }
  async saveProjectCopy() { try { const db = await this.getProjectDB(); const name = window.prompt('اسم النسخة', `تصميم ${new Date().toLocaleDateString('ar')}`)?.trim(); if (!name) return; const project: ProjectRecord = { id: crypto.randomUUID(), name, json: JSON.stringify(this.canvas.toJSON()), width: this.width, height: this.height, updatedAt: Date.now() }; await db.put('project', project, `copy:${project.id}`); this.toast('تم حفظ نسخة مستقلة من التصميم على هذا الجهاز.'); } catch { this.toast('تعذر حفظ النسخة في التخزين المحلي.'); } }
  async openProjectPicker() { try { const db = await this.getProjectDB(); const keys = await db.getAllKeys('project'); const projects = (await Promise.all(keys.filter(key => String(key).startsWith('copy:')).map(key => db.get('project', key)))) as (ProjectRecord | undefined)[]; if (!projects.length) { this.toast('لا توجد نسخ محفوظة بعد. استخدم «حفظ نسخة» أولاً.'); return; } const choice = window.prompt(`اكتب رقم التصميم لفتحه:\n${projects.map((project, index) => `${index + 1}. ${project?.name || 'نسخة'}`).join('\n')}`); const index = Number(choice) - 1; if (!Number.isInteger(index) || index < 0 || index >= projects.length) return; const project = projects[index]; if (project) await this.loadProject(project); } catch { this.toast('تعذر قراءة التصاميم المحفوظة.'); } }
  private async getProjectDB() { this.db ??= await openDB('la-luna-editor', 1, { upgrade(db) { if (!db.objectStoreNames.contains('project')) db.createObjectStore('project'); } }); return this.db; }
  private async loadProject(project: SavedProject) { this.restoring = true; try { this.width = project.width; this.height = project.height; this.canvas.setDimensions({ width: this.width, height: this.height }); await this.canvas.loadFromJSON(project.json); this.canvas.discardActiveObject(); this.selected = null; this.syncLayers(); this.fitCanvas(); this.canvas.renderAll(); } finally { this.restoring = false; } this.changed(); this.toast('تم فتح التصميم.'); }
  resetCanvas() { if (!window.confirm('سيتم بدء تصميم جديد مكان التصميم الحالي. يمكن التراجع عن ذلك.')) return; this.canvas.clear(); this.canvas.backgroundColor = '#fffaf1'; this.width = 1080; this.height = 1080; this.canvas.setDimensions({ width: this.width, height: this.height }); this.fitCanvas(); this.selected = null; this.changed(); this.toast('بدأ تصميم جديد.'); }
  selectTool(_tool: string) { this.canvas.isDrawingMode = false; this.drawing = false; this.canvas.selection = true; }
  addText(text: string, style: 'heading' | 'body' = 'body') { const obj = new IText(text, { left: this.width / 2 - 180, top: this.height / 2 - 30, width: 360, fontFamily: 'The Year of Handicrafts', fontSize: style === 'heading' ? 64 : 32, fontWeight: style === 'heading' ? 'bold' : 'normal', fill: '#292722', textAlign: 'center', direction: 'rtl', originX: 'left', originY: 'top' }); this.canvas.add(obj); this.setLayer(obj, style === 'heading' ? 'عنوان' : 'نص', style === 'heading' ? 'heading' : 'text'); this.canvas.setActiveObject(obj); this.canvas.requestRenderAll(); this.changed(); }
  addShape(shape: string) { let object: FabricObject; if (shape === 'circle') object = new Circle({ radius: 90, fill: '#d9b574', left: this.width / 2 - 90, top: this.height / 2 - 90 }); else if (shape === 'line') { const line = new Line([0, 0, 220, 0], { stroke: '#292722', strokeWidth: 8, left: this.width / 2 - 110, top: this.height / 2 }); this.canvas.add(line); const arrow = new Triangle({ width: 22, height: 24, fill: '#292722', angle: 90, left: this.width / 2 + 95, top: this.height / 2 - 11 }); this.setLayer(line, 'خط وسهم', 'shape-line'); this.setLayer(arrow, 'رأس السهم', 'shape'); this.canvas.setActiveObject(line); this.changed(); return; } else object = new Rect({ width: 250, height: 150, rx: 12, ry: 12, fill: '#d9b574', left: this.width / 2 - 125, top: this.height / 2 - 75 }); this.setLayer(object, shape === 'circle' ? 'دائرة' : 'مستطيل', 'shape'); this.canvas.add(object); this.canvas.setActiveObject(object); this.canvas.requestRenderAll(); this.changed(); }
  toggleDrawing() { this.drawing = !this.drawing; this.canvas.isDrawingMode = this.drawing; this.canvas.selection = !this.drawing; if (this.drawing) { this.canvas.freeDrawingBrush = new PencilBrush(this.canvas); this.canvas.freeDrawingBrush.width = this.drawingStrokeWidth; this.canvas.freeDrawingBrush.color = this.drawingColor; } }
  setDrawingColor(event: Event) { this.drawingColor = (event.target as HTMLInputElement).value; if (this.canvas?.freeDrawingBrush) this.canvas.freeDrawingBrush.color = this.drawingColor; }
  setStrokeWidth(size: number, forDrawing = false) { if (forDrawing) { this.drawingStrokeWidth = size; if (this.canvas?.freeDrawingBrush) this.canvas.freeDrawingBrush.width = size; return; } if (!this.selected || !this.isStrokeSelected) return; this.selected.set('strokeWidth', size); this.selectedStrokeWidth = size; this.selected.setCoords(); this.canvas.requestRenderAll(); this.changed(); }
   async addImage(event: Event) { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return; if (file.size > 12 * 1024 * 1024) { this.toast('الصورة كبيرة جداً. صغّرها إلى أقل من 12 ميغابايت قبل الإضافة.'); input.value = ''; return; } try { const src = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as string); reader.onerror = reject; reader.readAsDataURL(file); }); const image = await FabricImage.fromURL(src); const scale = Math.max(this.width / (image.width || 1), this.height / (image.height || 1)); image.set({ left: (this.width - (image.width || 1) * scale) / 2, top: (this.height - (image.height || 1) * scale) / 2, scaleX: scale, scaleY: scale }); this.canvas.add(image); this.canvas.sendObjectToBack(image); this.canvas.setActiveObject(image); this.imageBrightness = 1; this.imageBlur = 0; this.imagePixelate = 0; this.changed(); } catch { this.toast('تعذر تحميل الصورة المحددة.'); } input.value = ''; }
  async addPdfPage(event: Event) { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return; if (file.size > 20 * 1024 * 1024) { this.toast('ملف PDF كبير جداً. اختر ملفاً أصغر من 20 ميغابايت.'); input.value = ''; return; } try { const pdfjs = await import('pdfjs-dist'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.mjs', document.baseURI).toString(); const pdfDocument = await pdfjs.getDocument({ data: await file.arrayBuffer(), disableWorkerRendering: true }).promise; const page = await pdfDocument.getPage(1); const baseViewport = page.getViewport({ scale: 1 }); const viewport = page.getViewport({ scale: Math.min(2, 2400 / Math.max(baseViewport.width, baseViewport.height)) }); const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height); const context = canvas.getContext('2d'); if (!context) throw new Error('Canvas context unavailable'); await page.render({ canvas, canvasContext: context, viewport }).promise; const image = await FabricImage.fromURL(canvas.toDataURL('image/png')); const scale = Math.min(this.width / (image.width || 1), this.height / (image.height || 1)); image.set({ left: (this.width - (image.width || 1) * scale) / 2, top: (this.height - (image.height || 1) * scale) / 2, scaleX: scale, scaleY: scale }); this.canvas.add(image); this.setLayer(image, `PDF: ${file.name}`, 'pdf'); this.canvas.setActiveObject(image); this.imageBrightness = 1; this.imageBlur = 0; this.canvas.requestRenderAll(); this.changed(); } catch { this.toast('تعذرت قراءة ملف PDF. تأكدي أنه صالح وغير محمي بكلمة مرور.'); } input.value = ''; }
  addLogo() { const logo = new IText('☾  LA LUNA', { left: this.width / 2 - 210, top: this.height / 2 - 42, fontFamily: 'Century Gothic, Arial, sans-serif', fontSize: 58, fill: '#ffffff', charSpacing: 80 }); logo.setSelectionStyles({ fill: '#ffd629' }, 0, 1); this.canvas.add(logo); this.setLayer(logo, 'شعار La Luna', 'logo'); this.canvas.setActiveObject(logo); this.changed(); }
  addStar() { const star = new IText('☾', { left: this.width / 2 - 60, top: this.height / 2 - 80, fontSize: 140, fill: '#ffd629', fontFamily: 'Arial' }); this.canvas.add(star); this.setLayer(star, 'هلال La Luna', 'ornament'); this.canvas.setActiveObject(star); this.changed(); }
  async addSticker(kind: string) {
    const artwork: Record<string, string> = {
      worker: '<circle cx="50" cy="26" r="13"/><path d="M30 25h40l-5-14H35zM50 39v35m-18 27 18-27 18 27M50 52 30 80m20-28 20 28"/>',
      moon: '<path d="M66 13a39 39 0 1 0 24 68A39 39 0 0 1 66 13z"/>',
      citrus: '<circle cx="50" cy="50" r="37"/><circle cx="50" cy="50" r="7"/><path d="m50 13v30m26-19L55 45m32 5H57m19 26L55 55m-5 32V57M24 76l21-21m-32-5h30M24 24l21 21"/>',
      location: '<path d="M50 91S20 59 20 40a30 30 0 1 1 60 0C80 59 50 91 50 91z"/><circle cx="50" cy="40" r="10"/>',
      coffee: '<path d="M26 35h46l-5 51H32zM72 45h11a12 12 0 0 1 0 24H69M34 26h31M42 17q-8 7 0 13m15-13q-8 7 0 13"/>',
      crepe: '<path d="M19 72 56 24q5-6 10 0l17 14q5 4 1 10L47 82q-4 5-10 1L20 77q-4-1-1-5zM30 68l37-42m-23 51 35-39M40 43l31 26"/>',
      warning: '<path d="M50 12 92 87H8zM50 38v23m0 12v2"/>',
      arrow: '<path d="M15 50h62M57 25l25 25-25 25"/>'
    };
    const color = ['moon', 'citrus'].includes(kind) ? '#ffd629' : this.selectedColor || '#ffffff';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><g fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${artwork[kind] || artwork['warning']}</g></svg>`;
    try { const parsed = await loadSVGFromString(svg); const objects = parsed.objects.filter((object): object is FabricObject => object !== null); const object = util.groupSVGElements(objects, parsed.options); object.set({ left: this.width / 2 - 50, top: this.height / 2 - 50 }); this.canvas.add(object); this.setLayer(object, kind === 'moon' ? 'هلال La Luna' : kind === 'citrus' ? 'شريحة حمضيات' : `ملصق: ${kind}`, 'ornament'); this.canvas.setActiveObject(object); this.changed(); } catch { this.toast('تعذر تحميل الملصق.'); }
  }
  applyTemplate(event: Event) {
    const select = event.target as HTMLSelectElement; const type = select.value; if (!type) return;
    const presets: Record<string, { background: string; foreground: string; accent: string; title: string; subtitle: string }> = {
      hiring: { background: '#232522', foreground: '#fffaf1', accent: '#d9b574', title: 'نبحث عن\nمواهب جديدة', subtitle: 'انضم إلى فريقنا' },
      project: { background: '#f2e7d5', foreground: '#292722', accent: '#a66f54', title: 'خطوة جديدة\nفي مشروعنا', subtitle: 'تابعوا آخر مستجداتنا' },
      opening: { background: '#fffaf1', foreground: '#292722', accent: '#d9b574', title: 'قريباً\nالافتتاح', subtitle: 'تجربة استثنائية بانتظاركم' },
      coffee: { background: '#37251f', foreground: '#fff4df', accent: '#e5b65f', title: 'قهوة تحلّي\nيومكم', subtitle: 'زورونا واكتشفوا نكهتكم المفضلة' },
      sale: { background: '#f3d9ce', foreground: '#6f302b', accent: '#d9a51f', title: 'عرض لا\nيفوّت', subtitle: 'لفترة محدودة · تسوّقوا الآن' },
      event: { background: '#e7e2d2', foreground: '#26392f', accent: '#a66f54', title: 'أنتم على\nموعد معنا', subtitle: 'يسعدنا حضوركم ومشاركتكم' },
      menu: { background: '#f8ead2', foreground: '#492d22', accent: '#b57842', title: 'طبق اليوم', subtitle: 'طازج بمحبة · متوفر اليوم' },
      launch: { background: '#e5e9e1', foreground: '#26392f', accent: '#c18e50', title: 'شيء جديد\nفي الطريق', subtitle: 'استعدوا لاكتشاف جديدنا' }
    };
    const preset = presets[type] || presets['opening'];
    this.canvas.clear(); this.canvas.backgroundColor = preset.background;
    const centerX = this.width / 2;
    const titleObject = new IText(preset.title, { left: centerX, top: this.height * 0.34, width: this.width * 0.78, originX: 'center', originY: 'center', fontFamily: 'The Year of Handicrafts', fontSize: Math.min(92, this.width * 0.085), fontWeight: 'bold', fill: preset.foreground, textAlign: 'center', direction: 'rtl', lineHeight: 1.15 });
    const subObject = new IText(preset.subtitle, { left: centerX, top: this.height * 0.64, width: this.width * 0.78, originX: 'center', originY: 'center', fontFamily: 'The Year of Handicrafts', fontSize: Math.min(42, this.width * 0.04), fill: preset.accent, textAlign: 'center', direction: 'rtl' });
    const rule = new Rect({ left: centerX, top: this.height * 0.23, originX: 'center', originY: 'center', width: this.width * 0.2, height: Math.max(6, this.width * 0.006), fill: preset.accent, rx: 3, ry: 3 });
    this.canvas.add(rule, titleObject, subObject); this.setLayer(rule, 'خط زخرفي', 'accent'); this.setLayer(titleObject, 'عنوان القالب', 'heading'); this.setLayer(subObject, 'نص توضيحي', 'body'); this.canvas.setActiveObject(titleObject); this.syncSelection(); this.canvas.requestRenderAll(); this.fitCanvas(); this.changed(); select.value = '';
  }
  toggleTheme() { this.lightMode = !this.lightMode; document.documentElement.classList.toggle('light-theme', this.lightMode); localStorage.setItem('la-luna-theme', this.lightMode ? 'light' : 'dark'); }
  dismissWhatsNew() { this.whatsNewOpen = false; localStorage.setItem('la-luna-whats-new', 'social-tools-2026-12'); }
  applyPalette(palette: string) { const colors: Record<string, [string, string, string]> = { luna: ['#050505', '#ffffff', '#ffd629'], citrus: ['#ffd629', '#050505', '#f47755'], sand: ['#f2e7d5', '#292722', '#d9b574'], rose: ['#f3d9ce', '#6f302b', '#d9a51f'], olive: ['#e7e2d2', '#26392f', '#a66f54'], night: ['#232522', '#fffaf1', '#d9b574'] }; const [background, foreground, accent] = colors[palette] || colors['sand']; this.customBackground = background; this.customAccent = accent; this.applyColors(background, foreground, accent); }
  applyCustomPalette() { const background = this.customBackground; const accent = this.customAccent; this.applyColors(background, this.getReadableTextColor(background), accent); }
  private applyColors(background: string, foreground: string, accent: string) {
    if (!this.canvas) return;
    this.canvas.backgroundColor = background;
    for (const object of this.canvas.getObjects()) {
      const role = (object as LaLunaObject).laLunaRole || '';
      if (object instanceof IText && role === 'button-text') {
        object.set('fill', background);
      } else if (object instanceof IText && ['heading', 'body'].includes(role)) {
        object.set('fill', foreground);
      } else if (object instanceof IText && ['kicker', 'text'].includes(role)) {
        object.set('fill', accent);
      } else if (object instanceof IText && !role) {
        object.set('fill', foreground);
      } else if (object instanceof Circle && (role === 'ornament' || (!role && String(object.fill).startsWith('rgba')))) {
        object.set('fill', `${accent}20`);
      } else if (object instanceof Circle) {
        object.set('fill', accent);
      } else if (object instanceof Rect && (object as LaLunaObject).laLunaRole !== 'background-gradient' && object.left === 0 && object.top === 0 && object.width === this.width && object.height === this.height) {
        object.set('fill', background);
      } else if (object instanceof Rect && (role === 'frame' || (!role && String(object.fill).startsWith('rgba') && !!object.stroke))) {
        object.set('stroke', `${accent}88`);
      } else if (object instanceof Rect && role === 'accent') {
        object.set('fill', accent);
      } else if (object instanceof Rect && (role === 'shape' || (!role && !String(object.fill).startsWith('rgba')))) {
        object.set('fill', accent);
      } else if (object instanceof Triangle && role === 'shape') {
        object.set('fill', accent);
      } else if (object instanceof Line && role === 'shape-line') {
        object.set('stroke', accent);
      }
    }
    this.canvas.requestRenderAll();
    this.syncSelection();
    this.changed();
  }
  private getReadableTextColor(background: string) {
    const channels = background.slice(1).match(/.{2}/g)?.map(channel => parseInt(channel, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) || [1, 1, 1];
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.42 ? '#292722' : '#fffaf1';
  }
  applyStyle(style: string) {
    const textObjects = this.canvas.getObjects().filter((object): object is IText => object instanceof IText);
    for (const object of textObjects) {
      const styledObject = object as LaLunaObject;
      const role = styledObject.laLunaRole || '';
      const isHeading = role === 'heading' || role === 'kicker' || role === 'title';
      styledObject.laLunaBaseFontSize ??= object.fontSize;
      styledObject.laLunaBaseFontWeight ??= object.fontWeight;
      if (style === 'luxury') {
        const baseSize = styledObject.laLunaBaseFontSize || object.fontSize;
        const widestLine = Math.max(0, ...object.textLines.map((_, index) => object.getLineWidth(index)));
        const headingScale = isHeading && widestLine > 0 ? Math.min(1.12, (object.width * 0.94) / widestLine) : 1;
        object.set({ fontFamily: 'The Year of Handicrafts', fontWeight: isHeading ? 'bold' : 'normal', fontSize: baseSize * headingScale, charSpacing: 0, shadow: isHeading ? new Shadow({ color: 'rgba(166,111,54,0.32)', blur: 9, offsetX: 0, offsetY: 3 }) : null });
      } else if (style === 'playful') {
        object.set({ fontFamily: 'The Year of Handicrafts', fontWeight: 'bold', fontSize: styledObject.laLunaBaseFontSize, charSpacing: 0, shadow: null });
      } else {
        object.set({ fontFamily: 'The Year of Handicrafts', fontWeight: styledObject.laLunaBaseFontWeight, fontSize: styledObject.laLunaBaseFontSize, charSpacing: 0, shadow: null });
      }
    }
    this.canvas.requestRenderAll();
    this.changed();
  }
  updateBrandName(event: Event) { this.brandName = (event.target as HTMLInputElement).value; localStorage.setItem('la-luna-brand-name', this.brandName); }
  updateBrandColor(event: Event) { this.brandColor = (event.target as HTMLInputElement).value; localStorage.setItem('la-luna-brand-color', this.brandColor); }
  private readBrandKits(): BrandKit[] { try { return JSON.parse(localStorage.getItem('la-luna-brand-kits') || '[]') as BrandKit[]; } catch { return []; } }
  loadBrandKitLogo(event: Event) { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return; if (file.size > 4 * 1024 * 1024) { this.toast('حجم الشعار يجب أن يكون أقل من 4 ميغابايت.'); input.value = ''; return; } const reader = new FileReader(); reader.onload = () => this.brandKitLogo = String(reader.result || ''); reader.onerror = () => this.toast('تعذر قراءة ملف الشعار.'); reader.readAsDataURL(file); }
  saveBrandKit() { const name = this.brandKitName.trim(); if (!name) { this.toast('اكتب اسم العميل أولاً.'); return; } const kit: BrandKit = { id: crypto.randomUUID(), name, color: this.brandKitColor, ...(this.brandKitLogo ? { logo: this.brandKitLogo } : {}) }; this.brandKits = [...this.brandKits, kit]; localStorage.setItem('la-luna-brand-kits', JSON.stringify(this.brandKits)); this.brandKitName = ''; this.brandKitLogo = ''; this.toast('حُفظت هوية العميل على هذا الجهاز.'); }
  applyBrandKit(kit: BrandKit) { this.brandName = kit.name; this.brandColor = kit.color; localStorage.setItem('la-luna-brand-name', kit.name); localStorage.setItem('la-luna-brand-color', kit.color); if (kit.logo) void this.addBrandLogo(kit.logo); else this.addBrandName(); }
  deleteBrandKit(id: string) { this.brandKits = this.brandKits.filter(kit => kit.id !== id); localStorage.setItem('la-luna-brand-kits', JSON.stringify(this.brandKits)); }
  private async addBrandLogo(src: string) { try { const image = await FabricImage.fromURL(src); const scale = Math.min(this.width * 0.22 / (image.width || 1), this.height * 0.15 / (image.height || 1)); image.set({ left: this.width * 0.78, top: this.height * 0.84, originX: 'center', originY: 'center', scaleX: scale, scaleY: scale }); this.canvas.add(image); this.setLayer(image, `شعار ${this.brandName}`, 'brand-logo'); this.canvas.setActiveObject(image); this.changed(); } catch { this.toast('تعذر إضافة شعار الهوية.'); } }
  addBrandName() { if (!this.brandName.trim()) { this.toast('اكتب اسم النشاط أولاً ليُحفظ ضمن الهوية.'); return; } const object = new IText(this.brandName.trim(), { left: this.width / 2, top: this.height * 0.82, originX: 'center', originY: 'center', width: this.width * 0.76, fontFamily: 'The Year of Handicrafts', fontSize: 36, fill: this.brandColor, textAlign: 'center', direction: 'rtl' }); this.canvas.add(object); this.canvas.setActiveObject(object); this.changed(); }
  setAIMode(mode: 'discuss' | 'design') { this.aiMode = mode; }
  onAIInputKeydown(event: KeyboardEvent) { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); this.runAIAssistant(); } }
  async runAIAssistant() {
    if (this.aiBusy) return;
    this.aiAbortController?.abort();
    const requestMode = this.aiMode;
    const prompt = this.aiPrompt.trim();
    if (!prompt) { this.toast('اكتب وصفاً أو سؤالاً للمساعد أولاً.'); return; }
    const controller = new AbortController();
    this.aiAbortController = controller;
    this.aiRequestMode = requestMode;
    this.aiBusy = true;
    const conversation = this.aiConversations[requestMode];
    conversation.push({ role: 'user', text: prompt });
    this.aiDrafts[requestMode] = '';
    const timeout = setTimeout(() => controller.abort(new DOMException('انتهت مهلة إنشاء الاقتراح.', 'TimeoutError')), requestMode === 'design' ? 150_000 : 30_000);
    try {
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: conversation.slice(requestMode === 'discuss' ? -7 : -19).map(message => ({ role: message.role === 'assistant' ? 'model' : 'user', text: requestMode === 'discuss' ? message.text.slice(0, 1000) : message.text })),
          mode: requestMode
        })
      });
      if (!response.ok) {
        if (response.status === 503) throw new Error('خدمة Gemini غير مهيأة على الخادم بعد.');
        if (response.status === 429) throw new Error('تم تجاوز حد استخدام Gemini. تحقق من الحصة أو الفوترة في حساب Google AI Studio.');
        if (response.status === 504) throw new Error('استغرق إنشاء الاقتراح وقتاً أطول من المتوقع. جرّب وصفاً أقصر بعد قليل.');
        throw new Error(`تعذر الاتصال بخدمة Gemini (${response.status}).`);
      }
      const result = await response.json();
      const raw = result.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('');
      if (!raw) throw new Error('لم ترجع خدمة AI اقتراحاً صالحاً.');
      if (requestMode === 'discuss') {
        conversation.push({ role: 'assistant', text: raw.trim() });
        return;
      }
      let design: { title?: string; subtitle?: string; kicker?: string; cta?: string; layout?: string; background?: string; foreground?: string; accent?: string; imagePrompt?: string };
      try {
        design = JSON.parse(raw);
      } catch {
        throw new Error('تعذر تجهيز بيانات التصميم. أعد المحاولة بوصف أبسط.');
      }
      const safeColor = (value: string | undefined, fallback: string) => value && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
      const title = typeof design.title === 'string' ? design.title.slice(0, 100) : 'عنوان تصميمك';
      const subtitle = typeof design.subtitle === 'string' ? design.subtitle.slice(0, 140) : '';
      const kicker = typeof design.kicker === 'string' ? design.kicker.slice(0, 48) : '';
      const cta = typeof design.cta === 'string' ? design.cta.slice(0, 48) : '';
      const background = safeColor(design.background, '#f2e7d5');
      const foreground = safeColor(design.foreground, '#292722');
      const accent = safeColor(design.accent, '#d9b574');
      if (controller.signal.aborted) return;
      const centerX = this.width / 2;
      const imageTop = this.height * 0.69;
      const imageHeight = this.height * 0.2;
      const ctaTop = this.height * 0.91;
      this.canvas.clear();
      this.canvas.backgroundColor = background;
      const margin = this.width * 0.09;
      const frame = new Rect({ left: margin, top: margin, width: this.width - margin * 2, height: this.height - margin * 2, fill: 'rgba(0,0,0,0)', stroke: `${accent}88`, strokeWidth: Math.max(2, this.width * 0.002), rx: 22, ry: 22, selectable: false, evented: false });
      const ornament = new Circle({ left: this.width * 0.74, top: this.height * 0.17, radius: this.width * 0.16, fill: `${accent}20`, selectable: false, evented: false });
      this.canvas.add(frame, ornament);
      this.setLayer(frame, 'إطار زخرفي', 'frame');
      this.setLayer(ornament, 'زخرفة لونية', 'ornament');
      const heading = new IText(title, { left: centerX, top: this.height * 0.34, width: this.width * 0.76, originX: 'center', originY: 'center', fontFamily: 'The Year of Handicrafts', fontSize: Math.min(88, this.width * 0.082), fontWeight: 'bold', fill: foreground, textAlign: 'center', direction: 'rtl', lineHeight: 1.25 });
      const rule = new Rect({ left: centerX, top: this.height * 0.28, originX: 'center', originY: 'center', width: this.width * 0.18, height: Math.max(6, this.width * 0.006), fill: accent, rx: 3, ry: 3 });
      this.canvas.add(rule, heading);
      this.setLayer(rule, 'خط زخرفي', 'accent');
      this.setLayer(heading, 'العنوان الرئيسي', 'heading');
      if (kicker) {
        const label = new IText(kicker, { left: centerX, top: this.height * 0.19, originX: 'center', originY: 'center', fontFamily: 'The Year of Handicrafts', fontSize: Math.min(28, this.width * 0.026), fontWeight: 'bold', fill: accent, textAlign: 'center', direction: 'rtl' });
        this.canvas.add(label);
        this.setLayer(label, 'عنوان تمهيدي', 'kicker');
      }
      if (subtitle) {
        const detail = new IText(subtitle, { left: centerX, top: this.height * 0.49, width: this.width * 0.74, originX: 'center', originY: 'center', fontFamily: 'The Year of Handicrafts', fontSize: Math.min(34, this.width * 0.032), fill: foreground, textAlign: 'center', direction: 'rtl', lineHeight: 1.3 });
        this.canvas.add(detail);
        this.setLayer(detail, 'النص التوضيحي', 'body');
      }
      if (cta) {
        const pill = new Rect({ left: centerX, top: ctaTop, originX: 'center', originY: 'center', width: this.width * 0.38, height: this.height * 0.075, fill: accent, rx: 18, ry: 18 });
        const action = new IText(cta, { left: centerX, top: ctaTop, originX: 'center', originY: 'center', width: this.width * 0.34, fontFamily: 'The Year of Handicrafts', fontSize: Math.min(28, this.width * 0.026), fontWeight: 'bold', fill: background, textAlign: 'center', direction: 'rtl' });
        this.canvas.add(pill, action);
        this.setLayer(pill, 'زر دعوة للإجراء', 'accent');
        this.setLayer(action, 'نص الزر', 'button-text');
      }
      this.canvas.setActiveObject(heading);
      this.syncSelection();
      this.canvas.requestRenderAll();
      this.fitCanvas();
      this.changed();
      const designStatus = { role: 'assistant' as const, text: 'اكتمل التصميم وأُضيفت عناصره القابلة للتحرير. يمكنك متابعة العمل الآن، وسأضيف الصورة الاختيارية عند جاهزيتها.' };
      conversation.push(designStatus);
      this.aiBusy = false;
      this.aiRequestMode = undefined;
      const imageResponse = await fetch('/api/gemini-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ prompt: (design.imagePrompt || `${prompt}. Create a polished, high-quality visual for this social media design; no text, letters, logos, borders, or poster layout.`).slice(0, 1000) })
      });
      if (!imageResponse.ok) {
        if (imageResponse.status === 503) throw new Error('خدمة توليد الصور غير مهيأة على الخادم.');
        if (imageResponse.status === 429 || imageResponse.status === 504) {
          const reason = imageResponse.status === 429 ? 'حصة توليد الصور غير متاحة حالياً' : 'استغرق توليد الصورة وقتاً أطول من المتوقع';
          conversation.push({ role: 'assistant', text: `اكتمل التصميم وأُضيفت عناصره القابلة للتحرير، لكن ${reason}. أعد المحاولة لاحقاً؛ لا حاجة لإعادة إنشاء التصميم.` });
          this.toast(`اكتمل التصميم، لكن ${reason}.`);
          return;
        }
        conversation.push({ role: 'assistant', text: `اكتمل التصميم وأُضيفت عناصره القابلة للتحرير، لكن تعذّر توليد الصورة (${imageResponse.status}). أُبقي التصميم على اللوحة.` });
        this.toast('اكتمل التصميم، لكن تعذّر توليد الصورة.');
        return;
      }
      const imageResult = await imageResponse.json() as { mimeType?: string; data?: string };
      if (!imageResult.data || !imageResult.mimeType?.startsWith('image/')) throw new Error('لم ترجع خدمة توليد الصور صورة صالحة. أعد المحاولة.');
      if (controller.signal.aborted) return;
      const image = await FabricImage.fromURL(`data:${imageResult.mimeType};base64,${imageResult.data}`);
      const maxImageWidth = this.width * 0.62;
      const maxImageHeight = imageHeight;
      const imageScale = Math.min(maxImageWidth / (image.width || 1), maxImageHeight / (image.height || 1));
      image.set({ left: centerX, top: imageTop, originX: 'center', originY: 'center', scaleX: imageScale, scaleY: imageScale });
      image.setCoords();
      this.canvas.add(image);
      this.setLayer(image, 'صورة مولّدة للتصميم', 'generated-image');
      this.canvas.setActiveObject(heading);
      this.syncSelection();
      this.canvas.requestRenderAll();
      this.fitCanvas();
      this.changed();
      designStatus.text = `اكتمل التصميم ${design.layout === 'editorial' ? 'بتخطيط تحريري' : 'بتخطيط متوازن'} وأُضيفت إليه صورة مولّدة مرتبطة بالموضوع. العناصر قابلة للتحرير.`;
      this.toast('أُنشئ التصميم وأُضيفت إليه الصورة.');
    } catch (error) {
      if (controller.signal.reason?.name === 'TimeoutError') {
        const message = requestMode === 'design' ? 'تأخر إنشاء التصميم أو الصورة وانتهت المهلة. أعد المحاولة بعد قليل.' : 'تأخر رد المساعد وانتهت مهلة الانتظار. أعد إرسال رسالتك بعد قليل.';
        conversation.push({ role: 'assistant', text: message });
        this.toast(message);
        return;
      }
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : 'تعذر الاتصال بالمساعد. تحقق من اتصال الإنترنت ثم أعد المحاولة.';
      conversation.push({ role: 'assistant', text: message });
      this.toast(message);
    } finally { clearTimeout(timeout); if (this.aiAbortController === controller) { this.aiAbortController = undefined; this.aiRequestMode = undefined; this.aiBusy = false; } if (requestMode === 'discuss') this.changeDetector?.detectChanges(); }
  }
  cancelAIGeneration() { this.aiAbortController?.abort(); this.aiAbortController = undefined; this.aiBusy = false; this.toast('تم إلغاء إنشاء الاقتراح.'); }
  fitSelectedImage() { if (!(this.selected instanceof FabricImage)) return; const scale = Math.max(this.width / (this.selected.width || 1), this.height / (this.selected.height || 1)); this.selected.set({ left: (this.width - (this.selected.width || 1) * scale) / 2, top: (this.height - (this.selected.height || 1) * scale) / 2, scaleX: scale, scaleY: scale }); this.selected.setCoords(); this.canvas.requestRenderAll(); this.changed(); }
  rotateSelectedImage(degrees: number) { if (!(this.selected instanceof FabricImage)) return; this.selected.set('angle', ((this.selected.angle || 0) + degrees + 360) % 360); this.selected.setCoords(); this.canvas.requestRenderAll(); this.changed(); }
  flipSelectedImage(axis: 'x' | 'y') { if (!(this.selected instanceof FabricImage)) return; const key = axis === 'x' ? 'flipX' : 'flipY'; this.selected.set(key, !this.selected[key]); this.selected.setCoords(); this.canvas.requestRenderAll(); this.changed(); }
  setImageBrightness(event: Event) { this.imageBrightness = Number((event.target as HTMLInputElement).value); this.applyImageFilters(); }
  setImageBlur(event: Event) { this.imageBlur = Number((event.target as HTMLInputElement).value); this.applyImageFilters(); }
  private applyImageFilters() { if (!(this.selected instanceof FabricImage)) return; const imageFilters = []; if (this.imageBrightness !== 1) imageFilters.push(new filters.Brightness({ brightness: this.imageBrightness - 1 })); if (this.imageBlur) imageFilters.push(new filters.Blur({ blur: this.imageBlur })); if (this.imagePixelate) imageFilters.push(new filters.Pixelate({ blocksize: this.imagePixelate })); this.selected.filters = imageFilters; this.selected.applyFilters(); this.canvas.requestRenderAll(); this.changed(); }
  setImagePixelate(event: Event) { this.imagePixelate = Number((event.target as HTMLInputElement).value); this.applyImageFilters(); }
  async removeSelectedImageBackground() {
    if (!(this.selected instanceof FabricImage) || this.backgroundRemovalBusy) return;
    const image = this.selected;
    const source = image.getElement();
    this.backgroundRemovalBusy = true;
    try {
      const maxDimension = 1024;
      const scale = Math.min(1, maxDimension / Math.max(image.width || 1, image.height || 1));
      const inputCanvas = document.createElement('canvas');
      inputCanvas.width = Math.max(1, Math.round((image.width || 1) * scale));
      inputCanvas.height = Math.max(1, Math.round((image.height || 1) * scale));
      const inputContext = inputCanvas.getContext('2d');
      if (!inputContext) throw new Error('Canvas context unavailable');
      inputContext.drawImage(source as CanvasImageSource, 0, 0, inputCanvas.width, inputCanvas.height);
      const bitmap = await createImageBitmap(inputCanvas);
      const result = await this.removeBackgroundInWorker(bitmap, status => this.backgroundRemovalStatus = status);
      const resultCanvas = document.createElement('canvas');
      resultCanvas.width = result.width;
      resultCanvas.height = result.height;
      const resultContext = resultCanvas.getContext('2d');
      if (!resultContext) throw new Error('Canvas context unavailable');
      resultContext.putImageData(new ImageData(new Uint8ClampedArray(result.data), result.width, result.height), 0, 0);
      const replacement = await FabricImage.fromURL(resultCanvas.toDataURL('image/png'));
      replacement.set({ left: image.left, top: image.top, scaleX: (image.scaleX || 1) / scale, scaleY: (image.scaleY || 1) / scale, angle: image.angle, flipX: image.flipX, flipY: image.flipY, opacity: image.opacity });
      replacement.filters = image.filters;
      replacement.applyFilters();
      const objectIndex = this.canvas.getObjects().indexOf(image);
      const wasSelected = this.canvas.getActiveObject() === image;
      if (objectIndex < 0) return;
      this.canvas.remove(image);
      this.canvas.add(replacement);
      this.canvas.moveObjectTo(replacement, objectIndex);
      if (wasSelected) {
        this.canvas.setActiveObject(replacement);
        this.syncSelection();
      }
      this.canvas.requestRenderAll();
      this.changed();
      this.toast('أزيلت الخلفية. يمكنك التراجع لاستعادة الصورة الأصلية.');
    } catch (error) {
      console.error('Background removal failed', error);
      this.toast(`تعذرت إزالة الخلفية: ${error instanceof Error ? error.message : 'تحقق من اتصال الإنترنت.'}`);
    } finally { this.backgroundRemovalBusy = false; this.backgroundRemovalStatus = 'جارٍ إزالة الخلفية…'; }
  }
  private removeBackgroundInWorker(bitmap: ImageBitmap, onStatus: (status: string) => void): Promise<{ data: ArrayBuffer; width: number; height: number }> {
    this.backgroundWorker ??= new Worker(new URL('./background-removal.worker', import.meta.url), { type: 'module' });
    const worker = this.backgroundWorker;
    return new Promise((resolve, reject) => {
      const onMessage = (event: MessageEvent) => {
        if (event.data.status) { onStatus(event.data.status); return; }
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data.result);
      };
      const onError = (event: ErrorEvent) => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        reject(new Error(event.message));
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ bitmap }, [bitmap]);
    });
  }
  addTextBackdrop() { const rect = new Rect({ left: this.width * 0.12, top: this.height * 0.36, width: this.width * 0.76, height: this.height * 0.25, fill: 'rgba(0,0,0,0.52)', rx: 18, ry: 18 }); this.canvas.add(rect); this.canvas.sendObjectToBack(rect); this.canvas.setActiveObject(rect); this.layerNames.set(rect, 'خلفية شفافة للنص'); this.changed(); }
  setBackground(color: string) { this.canvas.backgroundColor = color; const gradient = this.canvas.getObjects().find(object => (object as LaLunaObject).laLunaRole === 'background-gradient'); if (gradient) this.canvas.remove(gradient); this.canvas.requestRenderAll(); this.changed(); }
  setBackgroundInput(event: Event) { this.setBackground((event.target as HTMLInputElement).value); }
  private makeGradient(width: number, height: number) { const coords = this.gradientDirection === 'horizontal' ? { x1: 0, y1: 0, x2: width, y2: 0 } : this.gradientDirection === 'vertical' ? { x1: 0, y1: 0, x2: 0, y2: height } : { x1: 0, y1: 0, x2: width, y2: height }; return new Gradient({ type: 'linear', gradientUnits: 'pixels', coords, colorStops: [{ offset: 0, color: this.gradientStart }, { offset: 1, color: this.gradientEnd }] }); }
  applyGradient() { if (!this.selected || !(this.isTextSelected || this.isShapeSelected)) return; const object = this.selected; const width = Math.max(1, object.width || 1); const height = Math.max(1, object.height || 1); object.set('fill', this.makeGradient(width, height)); object.dirty = true; object.setCoords(); this.canvas.requestRenderAll(); this.changed(); }
  applyBackgroundGradient() { const current = this.canvas.getObjects().find(object => (object as LaLunaObject).laLunaRole === 'background-gradient'); if (current) this.canvas.remove(current); const background = new Rect({ left: 0, top: 0, width: this.width, height: this.height, fill: this.makeGradient(this.width, this.height), selectable: false, evented: false }); this.setLayer(background, 'تدرّج الخلفية', 'background-gradient'); this.canvas.add(background); this.canvas.sendObjectToBack(background); this.canvas.backgroundColor = 'rgba(0,0,0,0)'; this.canvas.requestRenderAll(); this.changed(); }
  setShadowColor(event: Event) { this.shadowColor = (event.target as HTMLInputElement).value; this.updateTextShadow(); }
  setShadowValue(key: 'blur' | 'x' | 'y', event: Event) { const value = Number((event.target as HTMLInputElement).value); if (key === 'blur') this.shadowBlur = value; else if (key === 'x') this.shadowX = value; else this.shadowY = value; this.updateTextShadow(); }
  private updateTextShadow() { if (!(this.selected instanceof IText) || !this.selected.shadow) return; this.selected.set('shadow', new Shadow({ color: this.shadowColor, blur: this.shadowBlur, offsetX: this.shadowX, offsetY: this.shadowY })); this.canvas.requestRenderAll(); this.changed(); }
  async addTextShadowLayer() {
    if (!(this.selected instanceof IText)) return;
    const source = this.selected;
    const shadow = await source.clone();
    shadow.set({ left: (source.left || 0) + this.shadowX, top: (source.top || 0) + this.shadowY, fill: this.shadowColor, stroke: undefined, strokeWidth: 0, shadow: null });
    this.canvas.add(shadow);
    this.canvas.sendObjectBackwards(shadow);
    this.setLayer(shadow, 'ظل النص المنفصل', 'text-shadow-layer');
    this.canvas.setActiveObject(source);
    this.canvas.requestRenderAll();
    this.changed();
  }
  private getExportMultiplier() { const preset = this.exportPreset === 'instagram' ? 1080 / this.width : this.exportPreset === 'story' ? 1920 / this.height : this.exportPreset === 'facebook' ? 1200 / this.width : this.exportPreset === '2x' ? 2 : 1; return Math.max(0.1, Math.min(4, preset * this.exportQuality)); }
  exportPng() { try { this.download(this.canvas.toDataURL({ format: 'png', multiplier: this.getExportMultiplier() }), 'la-luna-design.png'); } catch { this.toast('تعذر تصدير الصورة. تحقق من مساحة الذاكرة المتاحة.'); } }
  async exportBatch() { const formats = [{ name: 'instagram-square', width: 1080, height: 1080 }, { name: 'instagram-portrait', width: 1080, height: 1350 }, { name: 'story-reels', width: 1080, height: 1920 }, { name: 'facebook-landscape', width: 1200, height: 630 }]; const snapshot = { json: JSON.stringify(this.canvas.toJSON()), width: this.width, height: this.height }; try { for (const format of formats) { this.restoring = true; this.width = snapshot.width; this.height = snapshot.height; this.canvas.setDimensions({ width: this.width, height: this.height }); await this.canvas.loadFromJSON(snapshot.json); this.restoring = false; if (this.width !== format.width || this.height !== format.height) this.resizeDesign(format.width, format.height, false); const url = this.canvas.toDataURL({ format: 'png', multiplier: this.exportQuality }); this.download(url, `la-luna-${format.name}.png`); await new Promise(resolve => setTimeout(resolve, 250)); } this.toast('تم تصدير المقاسات الأربعة.'); } catch { this.toast('تعذر إكمال التصدير الجماعي.'); } finally { this.restoring = true; try { this.width = snapshot.width; this.height = snapshot.height; this.canvas.setDimensions({ width: this.width, height: this.height }); await this.canvas.loadFromJSON(snapshot.json); this.fitCanvas(); this.canvas.renderAll(); } finally { this.restoring = false; } this.changed(false); } }
  async shareForReview() { try { const blob = await new Promise<Blob>((resolve, reject) => this.canvas.lowerCanvasEl.toBlob(result => result ? resolve(result) : reject(new Error('PNG unavailable')), 'image/png')); const file = new File([blob], 'la-luna-review.png', { type: 'image/png' }); if (navigator.canShare?.({ files: [file] }) && navigator.share) { await navigator.share({ title: 'تصميم للمراجعة', text: 'أرسل إليك هذا التصميم لأخذ رأيك.', files: [file] }); } else { this.download(URL.createObjectURL(blob), 'la-luna-review.png'); this.toast('تم تنزيل صورة المعاينة. أرسلها للشخص الذي تريد أخذ رأيه.'); } } catch (error) { if (error instanceof Error && error.name === 'AbortError') return; this.toast('تعذرت مشاركة التصميم. جرّب تنزيله بصيغة PNG.'); } }
  exportTransparentPng() { const backgroundColor = this.canvas.backgroundColor; const backgrounds = this.canvas.getObjects().filter(object => (object as LaLunaObject).laLunaRole === 'background-gradient'); try { this.canvas.backgroundColor = 'rgba(0,0,0,0)'; for (const object of backgrounds) object.set('visible', false); this.download(this.canvas.toDataURL({ format: 'png', multiplier: this.getExportMultiplier() }), 'la-luna-design-transparent.png'); } catch { this.toast('تعذر تصدير الصورة. تحقق من مساحة الذاكرة المتاحة.'); } finally { for (const object of backgrounds) object.set('visible', true); this.canvas.backgroundColor = backgroundColor; this.canvas.requestRenderAll(); } }
  exportSvg() { try { const svg = this.canvas.toSVG(); this.download(URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), 'la-luna-design.svg'); } catch { this.toast('تعذر تصدير SVG لهذا التصميم.'); } }
  async exportPdf() { try { const { jsPDF } = await import('jspdf'); const multiplier = this.getExportMultiplier(); const width = Math.round(this.width * multiplier); const height = Math.round(this.height * multiplier); const pdf = new jsPDF({ orientation: width >= height ? 'landscape' : 'portrait', unit: 'px', format: [width, height] }); pdf.addImage(this.canvas.toDataURL({ format: 'png', multiplier }), 'PNG', 0, 0, width, height); pdf.save('la-luna-design.pdf'); } catch { this.toast('تعذر تصدير PDF.'); } }
  private download(url: string, filename: string) { const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1000); }
  undo() { if (this.historyIndex <= 0) return; this.historyIndex--; void this.restoreHistory(); }
  redo() { if (this.historyIndex >= this.history.length - 1) return; this.historyIndex++; void this.restoreHistory(); }
  private async restoreHistory() { const snapshot = JSON.parse(this.history[this.historyIndex]) as HistorySnapshot; this.restoring = true; try { await this.canvas.loadFromJSON(snapshot.json); this.width = snapshot.width; this.height = snapshot.height; this.canvas.setDimensions({ width: this.width, height: this.height }); this.fitCanvas(); this.canvas.renderAll(); } finally { this.restoring = false; } this.syncLayers(); this.scheduleSave(); }
  private changed(record = true) { if (!this.canvas || this.restoring) return; this.syncLayers(); if (record) { const snapshot: HistorySnapshot = { json: JSON.stringify(this.canvas.toJSON()), width: this.width, height: this.height }; const serialized = JSON.stringify(snapshot); if (this.history[this.historyIndex] !== serialized) { this.history = this.history.slice(0, this.historyIndex + 1); this.history.push(serialized); if (this.history.length > 50) this.history.shift(); this.historyIndex = this.history.length - 1; } } this.scheduleSave(); }
  private scheduleSave() { clearTimeout(this.saveTimer); this.saveState = 'جارٍ الحفظ…'; this.saveTimer = setTimeout(async () => { try { const db = await this.getProjectDB(); const data: SavedProject = { json: JSON.stringify(this.canvas.toJSON()), width: this.width, height: this.height }; await db.put('project', data, 'current'); this.saveState = 'حُفظ محلياً'; } catch { this.saveState = 'تعذر الحفظ'; this.toast('تعذر الحفظ المحلي، ربما امتلأت مساحة المتصفح. صغّر الصور وصدّر عملك الآن.'); } }, 500); }
  private syncLayers() { this.layers = [...this.canvas.getObjects()].reverse().map((object, index) => ({ id: index, object, kind: object.type === 'i-text' ? 'T' : object.type === 'image' ? '▧' : object.type === 'path' ? '〰' : '◇', name: this.layerNames.get(object) || (object as LaLunaObject).laLunaName || (object instanceof IText ? object.text.slice(0, 22) || 'نص' : object.type === 'image' ? 'صورة' : object.type === 'path' ? 'رسم حر' : 'شكل') })); }
  private setLayer(object: FabricObject, name: string, role: string) { this.layerNames.set(object, name); (object as LaLunaObject).laLunaRole = role; (object as LaLunaObject).laLunaName = name; }
  renameLayer(object: FabricObject) { const current = this.layerNames.get(object) || (object as LaLunaObject).laLunaName || (object instanceof IText ? object.text.slice(0, 22) : object.type === 'image' ? 'صورة' : 'شكل'); const name = window.prompt('اسم الطبقة', current); if (name?.trim()) { this.layerNames.set(object, name.trim()); (object as LaLunaObject).laLunaName = name.trim(); this.changed(); } }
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
  private syncSelection() { this.selected = this.canvas.getActiveObject() || null; this.selectedText = this.selected instanceof IText ? this.selected.text : ''; this.isTextSelected = this.selected instanceof IText; this.selectedColor = String(this.selected?.get('fill') || '#24231f'); this.selectedFontSize = Number(this.selected?.get('fontSize') || 32); this.selectedOpacity = Number(this.selected?.opacity ?? 1); if (this.selected instanceof IText) { this.selectedFontFamily = this.selected.fontFamily || 'The Year of Handicrafts'; this.selectedLineHeight = this.selected.lineHeight || 1.16; this.selectedStroke = String(this.selected.stroke || '#ffffff'); this.selectedStrokeWidth = this.selected.strokeWidth || 0; } if (this.isStrokeSelected) this.selectedStrokeWidth = Number(this.selected?.get('strokeWidth') || 1); if (this.selected instanceof FabricImage) { const brightness = this.selected.filters.find(filter => filter.type === 'Brightness') as filters.Brightness | undefined; const blur = this.selected.filters.find(filter => filter.type === 'Blur') as filters.Blur | undefined; this.imageBrightness = 1 + (brightness?.brightness || 0); this.imageBlur = blur?.blur || 0; } this.syncLayers(); }
  selectLayer(object: FabricObject) { this.canvas.setActiveObject(object); this.canvas.requestRenderAll(); this.syncSelection(); }
  updateText(event: Event) { if (this.selected instanceof IText) { this.selected.set('text', (event.target as HTMLTextAreaElement).value); this.canvas.requestRenderAll(); this.changed(); } }
  updateColor(event: Event) { this.updateColorValue((event.target as HTMLInputElement).value); }
  updateColorValue(color: string) { if (this.selected) { this.selected.set('fill', color); this.selectedColor = color; this.canvas.requestRenderAll(); this.changed(); } }
  updateFontSize(event: Event) { if (this.selected instanceof IText) { this.selected.set('fontSize', Number((event.target as HTMLInputElement).value)); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); } }
  async updateFont(event: Event) { if (!(this.selected instanceof IText)) return; const text = this.selected; const font = (event.target as HTMLSelectElement).value; if (typeof document !== 'undefined' && document.fonts) await document.fonts.load(`64px "${font}"`, text.text); if (this.selected === text) { text.set({ fontFamily: font, dirty: true }); text.initDimensions(); text.setCoords(); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); } }
  updateLineHeight(event: Event) { if (this.selected instanceof IText) { this.selected.set('lineHeight', Number((event.target as HTMLInputElement).value)); this.canvas.requestRenderAll(); this.changed(); } }
  updateTextStroke(event: Event) { if (this.selected instanceof IText) { const color = (event.target as HTMLInputElement).value; this.selected.set('stroke', color); this.selectedStroke = color; this.canvas.requestRenderAll(); this.changed(); } }
  updateTextStrokeWidth(event: Event) { if (this.selected instanceof IText) { this.selected.set('strokeWidth', Number((event.target as HTMLInputElement).value)); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); } }
  toggleTextShadow(event: Event) { if (this.selected instanceof IText) { this.selected.set('shadow', (event.target as HTMLInputElement).checked ? new Shadow({ color: this.shadowColor, blur: this.shadowBlur, offsetX: this.shadowX, offsetY: this.shadowY }) : null); this.canvas.requestRenderAll(); this.changed(); } }
  toggleTextBackground(event: Event) { if (this.selected instanceof IText) { this.selected.set('textBackgroundColor', (event.target as HTMLInputElement).checked ? 'rgba(0,0,0,0.45)' : ''); this.canvas.requestRenderAll(); this.changed(); } }
  updateOpacity(event: Event) { if (this.selected) { this.selected.set('opacity', Number((event.target as HTMLInputElement).value)); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); } }
  updatePosition(key: 'left' | 'top', event: Event) { if (this.selected) { this.selected.set(key, Number((event.target as HTMLInputElement).value)); this.selected.setCoords(); this.canvas.requestRenderAll(); this.changed(); } }
  alignObjects(alignment: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') { const active = this.canvas.getActiveObject(); const objects = active instanceof ActiveSelection ? active.getObjects() : []; if (objects.length < 2) { this.toast('حدد عنصرين أو أكثر للمحاذاة باستخدام Shift.'); return; } const bounds = objects.map(object => ({ object, rect: object.getBoundingRect() })); const left = Math.min(...bounds.map(item => item.rect.left)); const right = Math.max(...bounds.map(item => item.rect.left + item.rect.width)); const top = Math.min(...bounds.map(item => item.rect.top)); const bottom = Math.max(...bounds.map(item => item.rect.top + item.rect.height)); for (const { object, rect } of bounds) { const current = object.getCenterPoint(); const x = alignment === 'left' ? left + rect.width / 2 : alignment === 'right' ? right - rect.width / 2 : alignment === 'centerX' ? (left + right) / 2 : current.x; const y = alignment === 'top' ? top + rect.height / 2 : alignment === 'bottom' ? bottom - rect.height / 2 : alignment === 'centerY' ? (top + bottom) / 2 : current.y; object.setPositionByOrigin(new Point(x, y), 'center', 'center'); object.setCoords(); } this.canvas.requestRenderAll(); this.changed(); }
  groupSelection() { const active = this.canvas.getActiveObject(); if (!(active instanceof ActiveSelection) || active.getObjects().length < 2) { this.toast('حدد عنصرين أو أكثر باستخدام Shift قبل التجميع.'); return; } const objects = active.getObjects(); this.canvas.discardActiveObject(); const group = new Group(objects); this.canvas.remove(...objects); this.canvas.add(group); this.canvas.setActiveObject(group); this.setLayer(group, 'مجموعة', 'group'); group.setCoords(); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); }
  ungroupSelection() { const active = this.canvas.getActiveObject(); if (!(active instanceof Group) || active instanceof ActiveSelection) { this.toast('حدد مجموعة لفك تجميعها.'); return; } const index = this.canvas.getObjects().indexOf(active); const objects = active.removeAll(); this.canvas.remove(active); this.canvas.insertAt(index, ...objects); for (const object of objects) object.setCoords(); this.canvas.discardActiveObject(); this.selected = null; this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); }
  alignText(align: string) { if (this.selected instanceof IText) { this.selected.set('textAlign', align); this.canvas.requestRenderAll(); this.changed(); } }
  toggleBold() { if (this.selected instanceof IText) { this.selected.set('fontWeight', this.selected.fontWeight === 'bold' ? 'normal' : 'bold'); this.canvas.requestRenderAll(); this.changed(); } }
  toggleVisible(object: FabricObject) { object.set('visible', !object.visible); this.canvas.requestRenderAll(); this.changed(); }
  moveLayer(object: FabricObject, forward: boolean) { forward ? this.canvas.bringObjectForward(object) : this.canvas.sendObjectBackwards(object); this.canvas.requestRenderAll(); this.changed(); }
  async duplicateObject(object: FabricObject | null) { if (!object) return; const clone = await object.clone(); clone.set({ left: (object.left || 0) + 24, top: (object.top || 0) + 24 }); const originalName = this.layerNames.get(object) || (object as LaLunaObject).laLunaName || (object instanceof IText ? object.text.slice(0, 22) || 'نص' : object.type === 'image' ? 'صورة' : 'شكل'); this.setLayer(clone, `${originalName} - نسخة`, (object as LaLunaObject).laLunaRole || 'shape'); this.canvas.add(clone); this.canvas.setActiveObject(clone); clone.setCoords(); this.syncSelection(); this.canvas.requestRenderAll(); this.changed(); }
  toggleLock(object: FabricObject) { const locked = object.selectable; object.set({ selectable: !locked, evented: !locked, lockMovementX: locked, lockMovementY: locked }); if (locked && this.selected === object) { this.canvas.discardActiveObject(); this.selected = null; } this.canvas.requestRenderAll(); this.changed(); }
  deleteSelected() { if (!this.selected) return; this.canvas.remove(this.selected); this.selected = null; this.canvas.discardActiveObject(); this.canvas.requestRenderAll(); this.changed(); }
  deleteAll() { if (!this.layers.length || !window.confirm('هل تريد حذف كل العناصر من التصميم؟')) return; this.canvas.discardActiveObject(); this.selected = null; this.canvas.remove(...this.canvas.getObjects()); this.canvas.requestRenderAll(); this.changed(); this.toast('تم حذف كل العناصر. يمكنك التراجع باستخدام زر التراجع.'); }
  private toast(message: string) { this.notice = message; clearTimeout(this.noticeTimer); this.noticeTimer = setTimeout(() => this.notice = '', 4200); }
}
