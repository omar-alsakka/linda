import { App } from './app';
import { IText, Rect } from 'fabric';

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
      text.charSpacing = 0;
      text.shadow = null;
      (text as IText).set = ((values: Record<string, unknown>) => { Object.assign(text, values); return text; }) as IText['set'];
      return text;
    };
    const heading = makeText('heading');
    const body = makeText('body');
    app.canvas = { getObjects: () => [heading, body], requestRenderAll: () => undefined } as never;
    (app as unknown as { changed: () => void }).changed = () => undefined;

    app.applyStyle('luxury');

    expect(heading.fontFamily).toBe('Cairo');
    expect(heading.charSpacing).toBe(0);
    expect(heading.shadow).toBeTruthy();
    expect(body.fontFamily).toBe('Cairo');
    expect(body.charSpacing).toBe(0);
    expect(body.shadow).toBeNull();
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
});
