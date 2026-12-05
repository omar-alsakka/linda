import { App } from './app';

describe('App', () => {
  it('starts with the square social post dimensions', () => {
    const app = new App();
    expect(app).toBeTruthy();
    expect(app.width).toBe(1080);
    expect(app.height).toBe(1080);
  });
});
