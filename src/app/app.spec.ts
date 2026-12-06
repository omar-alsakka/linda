import { App } from './app';
import { IText, Line, Rect } from 'fabric';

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

    expect(heading.fontFamily).toBe('Tajawal');
    expect(heading.charSpacing).toBe(0);
    expect(heading.shadow).toBeTruthy();
    expect(heading.fontSize).toBeCloseTo(44.8);
    expect(body.fontFamily).toBe('Tajawal');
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
    Object.assign(heading, { laLunaRole: 'heading', fontFamily: 'Tajawal', fontSize: 64, width: 360, textLines: ['a long headline'], charSpacing: 0, shadow: null, laLunaBaseFontSize: 64 });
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
});
