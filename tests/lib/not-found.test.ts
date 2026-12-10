import { expect, test, describe } from '@rstest/core';
import { SITE_PAGES, closestPage, editDistance, firstSegment } from '../../src/lib/not-found';

describe('firstSegment', () => {
  test('takes the first segment in lower case, without slashes, query or fragment', () => {
    expect(firstSegment('/Software/campaign-master/')).toBe('software');
    expect(firstSegment('about?x=1')).toBe('about');
    expect(firstSegment('/contact#form')).toBe('contact');
    expect(firstSegment('/')).toBe('');
    expect(firstSegment('')).toBe('');
  });
});

describe('editDistance', () => {
  test('counts single-character edits', () => {
    expect(editDistance('about', 'about')).toBe(0);
    expect(editDistance('sofware', 'software')).toBe(1);
    expect(editDistance('abuot', 'about')).toBe(2);
    expect(editDistance('', 'abc')).toBe(3);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });

  test('is symmetric', () => {
    expect(editDistance('robotics', 'robtoics')).toBe(editDistance('robtoics', 'robotics'));
  });
});

describe('closestPage', () => {
  const suggested = (path: string) => closestPage(path)?.path;

  test('suggests the page for a typo', () => {
    expect(suggested('/abuot')).toBe('/about');
    expect(suggested('/sofware')).toBe('/software');
    expect(suggested('/contcat')).toBe('/contact');
    expect(suggested('/acadmics')).toBe('/academics');
  });

  test('suggests the page for a prefix either way, and for a deeper path', () => {
    expect(suggested('/ab')).toBe('/about');
    expect(suggested('/ro')).toBe('/robotics');
    expect(suggested('/contact-me')).toBe('/contact');
    expect(suggested('/software/campaign-master')).toBe('/software');
    expect(suggested('/Robotics/')).toBe('/robotics');
  });

  test('knows the other names people try', () => {
    expect(suggested('/resume')).toBe('/about');
    expect(suggested('/projects')).toBe('/software');
    expect(suggested('/research')).toBe('/academics');
    expect(suggested('/home')).toBe('/');
    expect(suggested('/index.html')).toBe('/');
  });

  test('suggests nothing when no page is close', () => {
    expect(closestPage('/xyzzy-plugh')).toBeUndefined();
    expect(closestPage('/abc')).toBeUndefined();
    expect(closestPage('/a')).toBeUndefined();
    expect(closestPage('/')).toBeUndefined();
    expect(closestPage('/constructor')).toBeUndefined();
  });

  test('only ever suggests a page of the site', () => {
    for (const path of ['/abuot', '/resume', '/ro', '/home']) {
      expect(SITE_PAGES).toContain(closestPage(path));
    }
  });
});
