const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // Stub speechSynthesis and localStorage
  await page.addInitScript(() => {
    window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
    window.SpeechSynthesisUtterance = function() {};
    localStorage.clear();
  });
  await page.goto('/');
});

test('1. 페이지 로드 — 제목과 캔버스 표시', async ({ page }) => {
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('#lab-canvas')).toBeVisible();
  // 헤더에 앱 이름 포함
  await expect(page.locator('.header-title')).toContainText('자석 자극 실험판');
});

test('2. 자석 A 뒤집기 버튼 — 극 조합 변경', async ({ page }) => {
  // 초기 상태: A는 오른쪽 극이 S
  const polesDisplay = page.locator('[data-testid="poles-display"]');
  await expect(polesDisplay).toBeVisible();

  // 초기 극 레이블 확인
  const poleA = page.locator('#pole-a-label');
  const initialPole = await poleA.textContent();
  expect(['N', 'S']).toContain(initialPole.trim());

  // 뒤집기
  await page.click('[data-testid="flip-a-btn"]');
  const flippedPole = await poleA.textContent();
  // 뒤집히면 반대 극이어야 함
  expect(flippedPole.trim()).not.toBe(initialPole.trim());
});

test('3. 자석 B 뒤집기 버튼 — 극 조합 변경', async ({ page }) => {
  const poleB = page.locator('#pole-b-label');
  const initialPole = await poleB.textContent();

  await page.click('[data-testid="flip-b-btn"]');
  const flippedPole = await poleB.textContent();
  expect(flippedPole.trim()).not.toBe(initialPole.trim());
});

test('4. 자기력선 토글 — ON/OFF', async ({ page }) => {
  const btn = page.locator('[data-testid="toggle-field-btn"]');
  await expect(btn).toBeVisible();

  // 초기 상태: 켜짐 (active 클래스)
  await expect(btn).toHaveClass(/active/);
  const fieldLinesBefore = await page.evaluate(() => window.__getShowFieldLines());
  expect(fieldLinesBefore).toBe(true);

  // 클릭하여 끄기
  await btn.click();
  const fieldLinesAfter = await page.evaluate(() => window.__getShowFieldLines());
  expect(fieldLinesAfter).toBe(false);
  await expect(btn).not.toHaveClass(/active/);

  // 다시 켜기
  await btn.click();
  const fieldLinesOn = await page.evaluate(() => window.__getShowFieldLines());
  expect(fieldLinesOn).toBe(true);
});

test('5. 초기화 버튼 — 자석 위치·방향 리셋', async ({ page }) => {
  // 자석 A 뒤집기 후 초기화
  await page.click('[data-testid="flip-a-btn"]');
  await page.click('[data-testid="flip-b-btn"]');

  const beforeReset = await page.evaluate(() => window.__getMagnets());
  expect(beforeReset[0].flipped).toBe(true);
  expect(beforeReset[1].flipped).toBe(true);

  await page.click('[data-testid="reset-btn"]');

  const afterReset = await page.evaluate(() => window.__getMagnets());
  expect(afterReset[0].flipped).toBe(false);
  expect(afterReset[1].flipped).toBe(false);
});

test('6. 인력 감지 — N-S 가까이 이동 시 결과 카드 표시', async ({ page }) => {
  // 자석을 가까이 배치 (N-S 조합: 기본 상태)
  await page.evaluate(() => {
    window.__setMagnetPositions(300, 200, 370, 200); // 70px 간격 (< 120px)
  });

  const resultCard = page.locator('[data-testid="result-card"]');
  await expect(resultCard).toHaveClass(/attract/);
  await expect(page.locator('#result-title')).toContainText('끌어당겨요');
});

test('7. 척력 감지 — N-N 가까이 이동 시 밀어냄 표시', async ({ page }) => {
  // 자석 B 뒤집기 → B의 왼쪽이 N이 됨 (A 오른쪽도 N → N-N)
  // 기본: A 오른쪽=S, B 왼쪽=N → N-S (인력)
  // A 뒤집기 → A 오른쪽=N, B 왼쪽=N → N-N (척력)
  await page.evaluate(() => window.__setFlipped(0, true));

  await page.evaluate(() => {
    window.__setMagnetPositions(300, 200, 370, 200);
  });

  const resultCard = page.locator('[data-testid="result-card"]');
  await expect(resultCard).toHaveClass(/repel/);
  await expect(page.locator('#result-title')).toContainText('밀어내요');
});

test('8. 실험 횟수 카운터 — 거리 임계값 진입 시 증가', async ({ page }) => {
  const counterEl = page.locator('#counter-val');
  const before = parseInt(await counterEl.textContent());

  // 자석을 멀리 배치 후 가까이
  await page.evaluate(() => {
    window.__setMagnetPositions(100, 200, 500, 200);
  });
  await page.evaluate(() => {
    window.__setMagnetPositions(300, 200, 370, 200);
  });

  const after = parseInt(await counterEl.textContent());
  expect(after).toBeGreaterThan(before);
});

test('9. 극 조합 레이블 — S-S 조합 표시', async ({ page }) => {
  // 양쪽 뒤집기 → A 오른쪽=N, B 왼쪽=S → N-S → 다시 B 뒤집기 → B 왼쪽=N → N-N
  // S-S: A 뒤집기 안 함(오른쪽=S), B 뒤집기(왼쪽=S)
  await page.evaluate(() => window.__setFlipped(1, true));

  const poleA = page.locator('#pole-a-label');
  const poleB = page.locator('#pole-b-label');
  await expect(poleA).toHaveText('S');
  await expect(poleB).toHaveText('S');
});

test('10. localStorage 카운터 영속성 — 새 페이지에서도 유지', async ({ browser }) => {
  // 새 컨텍스트로 localStorage 격리 없이 테스트
  const context = await browser.newContext();
  const page1 = await context.newPage();

  await page1.addInitScript(() => {
    window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
    window.SpeechSynthesisUtterance = function() {};
  });
  await page1.goto('http://127.0.0.1:8080/');

  // 실험 카운터 직접 증가
  await page1.evaluate(() => {
    localStorage.setItem('magnet_exp_count', '7');
  });

  // 같은 컨텍스트에서 새 페이지 열기
  const page2 = await context.newPage();
  await page2.addInitScript(() => {
    window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
    window.SpeechSynthesisUtterance = function() {};
  });
  await page2.goto('http://127.0.0.1:8080/');

  const counter = page2.locator('#counter-val');
  await expect(counter).toHaveText('7');

  await context.close();
});
