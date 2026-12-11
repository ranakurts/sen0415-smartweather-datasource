import { test, expect } from '@grafana/plugin-e2e';
import { readFileSync } from 'node:fs';

const dashboardFile = 'smartweather-e2e.json';

// Parse the controlled CSV test fixture.
function parseCsv(content: string): string[][] {
  return content
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r?\n/)
    .map((line) =>
      line.split(',').map((cell) =>
        cell.replace(/^"|"$/g, '').replace(/""/g, '"')
      )
    );
}

test.describe('SmartWeather Content Validation', () => {

  test('changes forecast prediction model', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const model = page.getByRole('combobox', {
      name: 'Forecast model',
      exact: true,
    });

    const insights = page.getByRole('button', {
      name: 'Forecast insights',
      exact: true,
    });

    await expect(model).toBeVisible();

    await model.click();

    await page.getByRole('option', {
      name: 'Linear Regression',
      exact: true,
    }).click();

    await insights.click();

    const selected = page.getByText('Selected model', {
      exact: true,
    }).locator('..');

    await expect(selected).toContainText('Linear Regression');
    await expect(selected).toContainText(
      'Manually selected by the user.'
    );

    await model.click();

    await page.getByRole('option', {
      name: 'Exponential Smoothing',
      exact: true,
    }).click();

    await expect(selected).toContainText(
      'Exponential Smoothing'
    );

    await model.click();

    await page.getByRole('option', {
      name: 'Automatic model selection',
      exact: true,
    }).click();

    await expect(selected).toContainText(
      'Automatically selected using the lowest validation MAE.'
    );
  });

  test('displays forecast evaluation metrics', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    const panel = editor.panel.locator;

    await panel.getByRole('button', {
      name: 'Forecast insights',
      exact: true,
    }).click();

    for (const label of [
      'AI Forecast Insights',
      'Selected model',
      'MAE',
      'RMSE',
      'R²',
      'Validation samples',
      'Linear Regression',
      'Exponential Smoothing',
      'Model comparison',
      'Current value',
      'Predicted value',
      'Expected change',
      'Expected trend',
      'Training samples',
      'Estimated final-value range',
      'Automatic insight',
      'chronological 80/20',
    ]) {
      await expect(panel).toContainText(label);
    }

    for (const label of ['MAE', 'RMSE', 'R²']) {
      const card = panel.getByText(label, {
        exact: true,
      }).locator('..');

      await expect(card).toContainText(/-?\d+\.\d{3}/);
    }
  });

  test('validates environmental risk content', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    const panel = editor.panel.locator;

    await panel.getByRole('button', {
      name: 'Risk analysis',
      exact: true,
    }).click();

    for (const label of [
      'Environmental Risk Analysis',
      'Rule-based environmental assessment',
      'Educational risk indicators only.',
      'Current risk',
      'Forecast risk (6h)',
      'Expected risk change',
      'Evaluated measurements',
      'Forecasted measurements',
      'Ignored measurements',
      'Current environmental conditions',
      'Forecast environmental conditions',
      'Temperature',
      'Automatic Risk Insights',
      'maximum individual risk aggregation',
    ]) {
      await expect(panel).toContainText(label);
    }

    const currentGauge = panel.getByRole('img', {
      name: /^Current risk: \d+$/,
    });

    const forecastGauge = panel.getByRole('img', {
      name: /^Forecast risk \(6h\): \d+$/,
    });

    for (const gauge of [currentGauge, forecastGauge]) {
      await expect(gauge).toBeVisible();

      const label = await gauge.getAttribute('aria-label');

      expect(label).not.toBeNull();

      const score = Number(label!.split(':').pop());

      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }

    await expect(
      panel.getByText('Evaluated measurements', {
        exact: true,
      }).locator('..')
    ).toHaveText(/Evaluated measurements\s*1/);
  });

  test('validates measurements CSV content', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const menu = page.getByLabel('Export CSV', {
      exact: true,
    });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      menu.selectOption('measurements'),
    ]);

    expect(await download.failure()).toBeNull();

    const content = readFileSync(
      (await download.path())!,
      'utf8'
    );

    expect(content.charCodeAt(0)).toBe(0xFEFF);

    const [headers, ...rows] = parseCsv(content);

    expect(headers).toEqual([
      'Series',
      'Timestamp_UTC',
      'Value',
      'Unit',
      'Missing',
    ]);

    expect(rows).toHaveLength(72);

    for (const row of rows) {
      expect(row).toHaveLength(5);
      expect(row[0]).toBe('Temperature');
      expect(Number.isFinite(Date.parse(row[1]))).toBe(true);
      expect(row[2]).not.toBe('');
      expect(Number.isFinite(Number(row[2]))).toBe(true);
      expect(row[4]).toBe('false');
    }

    const values = rows.map((row) => Number(row[2]));

    expect(Math.min(...values)).toBe(5);
    expect(Math.max(...values)).toBe(44);
    expect(values[0]).toBe(24);
  });

  test('validates forecasts CSV content', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const menu = page.getByLabel('Export CSV', {
      exact: true,
    });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      menu.selectOption('forecasts'),
    ]);

    expect(await download.failure()).toBeNull();

    const content = readFileSync(
      (await download.path())!,
      'utf8'
    );

    const [headers, ...rows] = parseCsv(content);

    expect(headers).toEqual([
      'Series',
      'Timestamp_UTC',
      'Predicted_Value',
      'Lower_Estimate',
      'Upper_Estimate',
      'Unit',
      'Model',
      'Forecast_Hours',
      'Validation_MAE',
      'Validation_RMSE',
      'Validation_R2',
      'Training_Samples',
      'Validation_Samples',
      'Expected_Trend',
    ]);

    expect(rows).toHaveLength(6);

    let previousTime = Date.parse(
      '2026-11-30T23:00:00Z'
    );

    for (const row of rows) {
      expect(row).toHaveLength(14);
      expect(row[0]).toBe('Temperature');

      const timestamp = Date.parse(row[1]);

      expect(timestamp - previousTime).toBe(3600000);
      previousTime = timestamp;

      for (const index of [2, 3, 4, 8, 9, 11, 12]) {
        expect(row[index]).not.toBe('');
        expect(
          Number.isFinite(Number(row[index]))
        ).toBe(true);
      }

      expect(Number(row[3])).toBeLessThanOrEqual(
        Number(row[2])
      );

      expect(Number(row[4])).toBeGreaterThanOrEqual(
        Number(row[2])
      );

      expect([
        'Linear Regression',
        'Exponential Smoothing',
      ]).toContain(row[6]);

      expect(Number(row[7])).toBe(6);
      expect(Number(row[8])).toBeGreaterThanOrEqual(0);
      expect(Number(row[9])).toBeGreaterThanOrEqual(0);
      expect(Number(row[11])).toBeGreaterThan(0);
      expect(Number(row[12])).toBeGreaterThan(0);
    }
  });

  test('validates anomalies CSV content', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const menu = page.getByLabel('Export CSV', {
      exact: true,
    });

    const markers = page.getByTestId('weather-anomaly');

    await expect(markers.first()).toBeVisible();

    const markerCount = await markers.count();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      menu.selectOption('anomalies'),
    ]);

    expect(await download.failure()).toBeNull();

    const content = readFileSync(
      (await download.path())!,
      'utf8'
    );

    const [headers, ...rows] = parseCsv(content);

    expect(headers).toEqual([
      'Series',
      'Timestamp_UTC',
      'Observed_Value',
      'Expected_Value',
      'Standard_Deviation',
      'Z_Score',
      'Direction',
      'Severity',
      'Unit',
    ]);

    expect(rows).toHaveLength(markerCount);

    for (const row of rows) {
      expect(row).toHaveLength(9);
      expect(row[0]).toBe('Temperature');
      expect(Number.isFinite(Date.parse(row[1]))).toBe(true);

      expect(row[2]).not.toBe('');
      expect(Number.isFinite(Number(row[2]))).toBe(true);

      if (Number.isFinite(Number(row[5]))) {
        expect(Math.abs(Number(row[5])))
          .toBeGreaterThanOrEqual(2.5);
      } else {
        expect([
          'Positive infinity',
          'Negative infinity',
        ]).toContain(row[5]);
      }

      expect(row[6]).not.toBe('');
      expect(row[7]).not.toBe('');
    }

    const observed = rows.map((row) => Number(row[2]));

    expect(observed).toContain(44);
    expect(observed).toContain(5);
  });

});
