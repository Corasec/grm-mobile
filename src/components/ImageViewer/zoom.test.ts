import { clampOffset, clampScale, distance } from './zoom';

it('measures the pinch and keeps the zoom between 1 and 5 times', () => {
  expect(distance({ pageX: 0, pageY: 0 }, { pageX: 3, pageY: 4 })).toBe(5);
  expect(clampScale(0.5)).toBe(1);
  expect(clampScale(2)).toBe(2);
  expect(clampScale(9)).toBe(5);
});

it('lets the enlarged photo move only as far as it exceeds the screen', () => {
  expect(clampOffset(50, 1, 400)).toBe(0); // not enlarged: stays centred
  expect(clampOffset(500, 2, 400)).toBe(200); // twice as large: 200 px on each side
  expect(clampOffset(-500, 2, 400)).toBe(-200);
  expect(clampOffset(120, 2, 400)).toBe(120);
});
