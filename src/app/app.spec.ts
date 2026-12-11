import { App } from './app';
import { TestBed } from '@angular/core/testing';
import { Gradient, IText, Line, Rect, Shadow } from 'fabric';

vi.mock('fabric', async importOriginal => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    Canvas: class {
      on() { return this; }
      off() { return this; }
      setDimensions() { return this; }
      requestRenderAll() { return this; }
      renderAll() { return this; }
      dispose() { return this; }
      getObjects() { return []; }
      toJSON() { return '{}'; }
    }
  };
});

describe('App', () => {
  it('starts with the square social post dimensions', () => {
    const app = new App();
    expect(app).toBeTruthy();
    expect(app.width).toBe(1080);
    expect(app.height).toBe(1080);
  });

  it('keeps Arabic letters connected in luxury typography and gives headings a restrained accent', () => {
    const app = new App();
    const makeText = (role: string) => {
      const text = Object.create(IText.prototype) as IText & { laLunaRole: string };
      text.laLunaRole = role;
      text.fontFamily = 'Tahoma';
      text.fontSize = role === 'heading' ? 40 : 20;
      text.width = 360;
      text.textLines = ['sample'];
      text.fontWeight = 'normal';
      text.charSpacing = 0;
      text.shadow = null;
      text.getLineWidth = (() => role === 'heading' ? 300 : 180) as IText['getLineWidth'];
      (text as IText).set = ((values: Record<string, unknown>) => { Object.assign(text, values); return text; }) as IText['set'];
      return text;
    };
    const heading = makeText('heading');
    const body = makeText('body');
    app.canvas = { getObjects: () => [heading, body], requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.applyStyle('luxury');

    expect(heading.fontFamily).toBe('The Year of Handicrafts');
    expect(heading.charSpacing).toBe(0);
    expect(heading.shadow).toBeTruthy();
    expect(heading.fontSize).toBeCloseTo(44.8);
    expect(body.fontFamily).toBe('The Year of Handicrafts');
    expect(body.charSpacing).toBe(0);
    expect(body.shadow).toBeNull();

    app.applyStyle('minimal');

    expect(heading.fontSize).toBe(40);
    expect(heading.fontWeight).toBe('normal');
    expect(heading.shadow).toBeNull();
  });

  it('recolors accent shapes without filling a decorative frame', () => {
    const app = new App();
    const frame = new Rect({ fill: 'rgba(0,0,0,0)', stroke: '#d9b57488' }) as Rect & { laLunaRole: string };
    frame.laLunaRole = 'frame';
    const accent = new Rect({ fill: '#d9b574' }) as Rect & { laLunaRole: string };
    accent.laLunaRole = 'accent';
    const objects = [frame, accent];
    app.canvas = { backgroundColor: '', getObjects: () => objects, getActiveObject: () => undefined, requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.customBackground = '#101010';
    app.customAccent = '#aa3377';
    app.applyCustomPalette();

    expect(app.canvas.backgroundColor).toBe('#101010');
    expect(frame.fill).toBe('rgba(0,0,0,0)');
    expect(frame.stroke).toBe('#aa337788');
    expect(accent.fill).toBe('#aa3377');
  });

  it('applies the La Luna brand palette to the canvas', () => {
    const app = new App();
    app.canvas = { backgroundColor: '', getObjects: () => [], getActiveObject: () => undefined, requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.applyPalette('luna');

    expect(app.canvas.backgroundColor).toBe('#050505');
    expect(app.customBackground).toBe('#050505');
    expect(app.customAccent).toBe('#ffd629');
  });

  it('does not enlarge a long luxury heading beyond its available width', () => {
    const app = new App();
    const heading = Object.create(IText.prototype) as IText & { laLunaRole: string; laLunaBaseFontSize: number };
    Object.assign(heading, { laLunaRole: 'heading', fontFamily: 'The Year of Handicrafts', fontSize: 64, width: 360, textLines: ['a long headline'], charSpacing: 0, shadow: null, laLunaBaseFontSize: 64 });
    heading.getLineWidth = (() => 500) as IText['getLineWidth'];
    (heading as IText).set = ((values: Record<string, unknown>) => { Object.assign(heading, values); return heading; }) as IText['set'];
    app.canvas = { getObjects: () => [heading], requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.applyStyle('luxury');

    expect(heading.fontSize).toBeCloseTo(64 * (360 * 0.94 / 500));
  });

  it('starts at 100% when the canvas fits and scales down only for smaller work areas', () => {
    const app = new App();
    const area = document.createElement('div');
    Object.defineProperties(area, { clientWidth: { value: 1200, configurable: true }, clientHeight: { value: 1200, configurable: true } });
    app.canvasArea = { nativeElement: area } as never;
    app.canvas = { setDimensions: () => undefined } as never;
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px', paddingBottom: '0px' } as CSSStyleDeclaration);

    app.fitCanvas();
    expect(app.zoomLevel).toBe(1);

    Object.defineProperties(area, { clientWidth: { value: 600, configurable: true }, clientHeight: { value: 800, configurable: true } });
    app.fitCanvas();
    expect(app.zoomLevel).toBeCloseTo(600 / 1080);
  });

  it('updates the selected line thickness from the five size options', () => {
    const app = new App();
    const line = new Line([0, 0, 100, 0], { strokeWidth: 4 });
    app.selected = line;
    app.canvas = { requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.setStrokeWidth(14);

    expect(line.strokeWidth).toBe(14);
    expect(app.strokeSizes).toEqual([2, 4, 8, 14, 22]);
  });

  it('updates the free drawing brush thickness', () => {
    const app = new App();
    const brush = { width: 8 };
    app.canvas = { freeDrawingBrush: brush } as never;

    app.setStrokeWidth(22, true);

    expect(brush.width).toBe(22);
    expect(app.drawingStrokeWidth).toBe(22);
  });

  it('applies a directional linear gradient to selected editable text and shapes', () => {
    const app = new App();
    const shape = new Rect({ width: 120, height: 80, fill: '#000000' });
    app.selected = shape;
    app.gradientStart = '#112233';
    app.gradientEnd = '#aabbcc';
    app.gradientDirection = 'horizontal';
    app.canvas = { requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.applyGradient();

    expect(shape.fill).toBeInstanceOf(Gradient);
    expect((shape.fill as Gradient<'linear'>).coords).toMatchObject({ x1: 0, y1: 0, x2: 120, y2: 0 });
    expect((shape.fill as Gradient<'linear'>).colorStops.map(stop => stop.color)).toEqual(['#112233', '#aabbcc']);
    expect(shape.toObject().fill).toMatchObject({ type: 'linear', colorStops: [{ color: '#112233' }, { color: '#aabbcc' }] });
  });

  it('updates editable text shadow color and offsets', () => {
    const app = new App();
    const text = Object.create(IText.prototype) as IText;
    Object.assign(text, { shadow: new Shadow({ color: '#000000', blur: 12, offsetX: 2, offsetY: 3 }), set(values: Record<string, unknown>) { if (typeof values === 'string') Object.assign(this, { [values]: arguments[1] }); else Object.assign(this, values); return this; }, toObject() { return { shadow: this.shadow?.toObject() }; } });
    app.selected = text;
    app.shadowColor = '#123456';
    app.shadowBlur = 20;
    app.shadowX = -4;
    app.shadowY = 7;
    app.canvas = { requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    (app as unknown as { updateTextShadow: () => void }).updateTextShadow();

    expect(text.shadow).toMatchObject({ color: '#123456', blur: 20, offsetX: -4, offsetY: 7 });
    expect(text.toObject().shadow).toMatchObject({ color: '#123456', blur: 20, offsetX: -4, offsetY: 7 });
  });

  it('stores the background gradient as an editable canvas layer', () => {
    const app = new App();
    const objects: Rect[] = [];
    const canvas = {
      backgroundColor: '#ffffff',
      getObjects: () => objects,
      add: (object: Rect) => objects.push(object),
      sendObjectToBack: () => undefined,
      requestRenderAll: () => undefined
    };
    app.canvas = canvas as never;
    (app as unknown as { setLayer: (object: Rect, name: string, role: string) => void }).setLayer = (object, name, role) => Object.assign(object, { laLunaName: name, laLunaRole: role });
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.applyBackgroundGradient();

    expect(canvas.backgroundColor).toBe('rgba(0,0,0,0)');
    expect(objects).toHaveLength(1);
    expect(objects[0].fill).toBeInstanceOf(Gradient);
    expect((objects[0] as Rect & { laLunaRole: string }).laLunaRole).toBe('background-gradient');
    expect(objects[0].toObject().fill).toMatchObject({ type: 'linear' });
  });

  it('changes the selected text font without changing its content and recalculates bounds', async () => {
    const app = new App();
    const text = Object.create(IText.prototype) as IText & { set(key: string | Record<string, unknown>, value?: unknown): IText };
    const initDimensions = vi.fn();
    const setCoords = vi.fn();
    Object.assign(text, { text: 'نص تجريبي طويل لا يجب أن يختفي حتى عند تكبير الخط', fontFamily: 'The Year of Handicrafts', set(key: string | Record<string, unknown>, value?: unknown) { if (typeof key === 'string') Object.assign(this, { [key]: value }); else Object.assign(this, key); return this; }, initDimensions, setCoords });
    app.selected = text;
    app.canvas = { requestRenderAll: () => undefined } as never;
    (app as unknown as { syncSelection: () => void }).syncSelection = () => { app.selectedText = text.text; };
    (app as unknown as { changed: () => void }).changed = () => undefined;

    await app.updateFont({ target: { value: 'Cairo' } } as unknown as Event);

    expect(text.text).toBe('نص تجريبي طويل لا يجب أن يختفي حتى عند تكبير الخط');
    expect(text.fontFamily).toBe('Cairo');
    expect(app.selectedText).toBe(text.text);
    expect(initDimensions).toHaveBeenCalledOnce();
    expect(setCoords).toHaveBeenCalledOnce();
  });

  it('sends the conversation history with the selected discuss mode and keeps it isolated', async () => {
    const app = new App();
    const detectChanges = vi.fn();
    (app as unknown as { changeDetector: { detectChanges: () => void } }).changeDetector = { detectChanges };
    app.aiMode = 'discuss';
    app.aiPrompt = 'اقترح ألواناً لمقهى';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'جرّب البني الدافئ مع لون كريمي.' }] } }] })
    } as Response);

    await app.runAIAssistant();

    const request = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/gemini');
    expect(request).toMatchObject({ mode: 'discuss', messages: [{ role: 'user', text: 'اقترح ألواناً لمقهى' }] });
    expect(request.prompt).toBeUndefined();
    expect(app.aiConversations.discuss.map(message => message.role)).toEqual(['user', 'assistant']);
    expect(app.aiConversations.discuss[1].text).toContain('البني الدافئ');
    expect(app.aiConversations.design).toEqual([]);
    expect(detectChanges).toHaveBeenCalled();
    fetchMock.mockRestore();
  });

  it('truncates long discussion history so follow-up requests stay valid for the server', async () => {
    const app = new App();
    app.aiMode = 'discuss';
    app.aiPrompt = 'سؤال جديد';
    app.aiConversations.discuss = [
      { role: 'user', text: 'اقترح ألواناً لمقهى' },
      { role: 'assistant', text: 'ر'.repeat(2500) },
      { role: 'user', text: 'سؤال ثانٍ' },
      { role: 'assistant', text: 'ر'.repeat(1200) }
    ];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'تم' }] } }] })
    } as Response);

    await app.runAIAssistant();

    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages).toHaveLength(5);
    expect(body.messages.every((message: { text: string }) => message.text.length <= 1000)).toBe(true);
    expect(body.messages[1].text).toHaveLength(1000);
    expect(body.messages[3].text).toHaveLength(1000);
    expect(body.messages.at(-1)).toMatchObject({ role: 'user', text: 'سؤال جديد' });
    fetchMock.mockRestore();
  });

  it('renders discussion replies in the chat without waiting for another interaction', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    (app as unknown as { loadArabicFonts: () => Promise<void> }).loadArabicFonts = () => Promise.resolve();
    const ResizeObserverStub = class { observe() {} unobserve() {} disconnect() {} };
    const originalResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'جرّب البني الدافئ مع كريمي فاتح.' }] } }] })
    } as Response);
    try {
      app.assistantOpen = true;
      app.aiMode = 'discuss';
      app.aiPrompt = 'اقترح ألواناً لمقهى';
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).not.toContain('البني الدافئ');

      await app.runAIAssistant();

      expect(app.aiConversations.discuss.at(-1)?.text).toContain('البني الدافئ');
      expect(fixture.nativeElement.textContent).toContain('جرّب البني الدافئ مع كريمي فاتح.');
    } finally {
      fetchMock.mockRestore();
      globalThis.ResizeObserver = originalResizeObserver;
    }
  });

  it('limits discuss history to recent turns and recovers after a timed-out request', async () => {
    vi.useFakeTimers();
    const app = new App();
    app.aiMode = 'discuss';
    app.aiPrompt = 'سؤال جديد';
    app.aiConversations.discuss = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? 'user' as const : 'assistant' as const,
      text: `رسالة ${index}`
    }));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
    }));

    const request = app.runAIAssistant();
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages).toHaveLength(7);
    expect(body.messages[0].text).toBe('رسالة 4');
    expect(body.messages.at(-1)).toMatchObject({ role: 'user', text: 'سؤال جديد' });

    await vi.advanceTimersByTimeAsync(30_000);
    await request;

    expect(app.aiBusy).toBe(false);
    expect(app.aiConversations.discuss.at(-1)?.text).toContain('انتهت مهلة الانتظار');
    fetchMock.mockRestore();
    vi.useRealTimers();
  });

  it('shows a useful assistant message when a discuss request fails', async () => {
    const app = new App();
    app.aiMode = 'discuss';
    app.aiPrompt = 'فكرة لمتجر عطور';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 502 } as Response);

    await app.runAIAssistant();

    expect(app.aiConversations.discuss).toHaveLength(2);
    expect(app.aiConversations.discuss[1].role).toBe('assistant');
    expect(app.aiConversations.discuss[1].text).toContain('502');
    expect(app.aiBusy).toBe(false);
    fetchMock.mockRestore();
  });

  it('exports transparency without changing the canvas background or gradient layer visibility', () => {
    const app = new App();
    const backgroundLayer = { visible: true, set: vi.fn(function (this: { visible: boolean }, key: string, value: boolean) { this[key as 'visible'] = value; }) };
    let capturedBackground: unknown;
    app.canvas = {
      backgroundColor: '#ffffff',
      getObjects: () => [backgroundLayer],
      toDataURL: () => { capturedBackground = app.canvas.backgroundColor; return 'data:image/png;base64,abc'; },
      requestRenderAll: () => undefined
    } as never;
    (app as unknown as { download: (url: string, filename: string) => void }).download = vi.fn();
    (backgroundLayer as typeof backgroundLayer & { laLunaRole: string }).laLunaRole = 'background-gradient';

    app.exportTransparentPng();

    expect(capturedBackground).toBe('rgba(0,0,0,0)');
    expect(backgroundLayer.visible).toBe(true);
    expect(app.canvas.backgroundColor).toBe('#ffffff');
    expect((app as unknown as { download: ReturnType<typeof vi.fn> }).download).toHaveBeenCalledWith('data:image/png;base64,abc', 'la-luna-design-transparent.png');
  });

  it('reports an invalid design response without leaving the request busy', async () => {
    const app = new App();
    const objects: object[] = [];
    const canvas = {
      clear: () => { objects.length = 0; },
      add: (...added: object[]) => objects.push(...added),
      getObjects: () => objects,
      setActiveObject: vi.fn(),
      requestRenderAll: vi.fn()
    };
    app.canvas = canvas as never;
    (app as unknown as { syncLayers: () => void }).syncLayers = () => undefined;
    app.aiMode = 'design';
    app.aiPrompt = 'إعلان افتتاح مقهى';
    (app as unknown as { changed: () => void }).changed = () => undefined;
    (app as unknown as { syncSelection: () => void }).syncSelection = () => undefined;
    (app as unknown as { fitCanvas: () => void }).fitCanvas = () => undefined;
    let toastMessage = '';
    (app as unknown as { toast: (message: string) => void }).toast = message => toastMessage = message;
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'not valid json' }] } }] }) } as Response);

    await app.runAIAssistant();

    const designRequest = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(designRequest).toMatchObject({ mode: 'design', messages: [{ role: 'user', text: 'إعلان افتتاح مقهى' }] });
    expect(app.aiConversations.design.some(message => message.text.includes('تعذر تجهيز بيانات التصميم'))).toBe(true);
    expect(app.aiConversations.discuss).toEqual([]);
    expect(toastMessage).toContain('تعذر تجهيز بيانات التصميم');
    expect(app.aiBusy).toBe(false);
    fetchMock.mockRestore();
  });

});
