import { test, expect, PanelEditPage } from '@grafana/plugin-e2e';
import { Page } from '@playwright/test';
import { WeatherOptions } from '../src/types';

const FORECAST = /\/openmeteo\/forecast\?/;

async function openEditor(panelEditPage: PanelEditPage, readProvisionedDataSource: any) {
  const ds = await readProvisionedDataSource<WeatherOptions>({ fileName: 'datasources.yml' });
  await panelEditPage.datasource.set(ds.name);
  await panelEditPage.setVisualization('Table');
  return panelEditPage.getQueryEditorRow('A');
}

async function pickCity(page: Page, row: ReturnType<PanelEditPage['getQueryEditorRow']>, city: string) {
  await row.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: city, exact: true }).click();
}

/** Replaces the metric selection with exactly the given labels. */
async function pickMetrics(page: Page, row: ReturnType<PanelEditPage['getQueryEditorRow']>, labels: string[]) {
  const input = row.getByRole('combobox', { name: 'Metrics' });
  await input.focus();
  for (let i = 0; i < 4; i++) {
    await input.press('Backspace');
  }
  for (const label of labels) {
    await input.fill(label.split(' ')[0]);
    await page.getByRole('option', { name: label }).click();
    await input.focus();
  }
  await input.press('Escape');
}

test('query editor renders with the author name', async ({ panelEditPage, readProvisionedDataSource }) => {
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  await expect(row.getByRole('combobox', { name: 'City' })).toBeVisible();
  await expect(row.getByRole('combobox', { name: 'Metrics' })).toBeVisible();
  await expect(row.getByText('Developed by Rana Neslihan Kurt')).toBeVisible();
});

test('default query returns all four metrics', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  const req = page.waitForResponse(FORECAST);
  await pickCity(page, row, 'Berlin');
  expect((await req).ok()).toBeTruthy();
  for (const name of ['Temperature', 'Humidity', 'Wind speed', 'Precipitation']) {
    await expect(panelEditPage.panel.locator).toContainText(name);
  }
});

test('city selection changes the coordinates sent to the API', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  const req = page.waitForRequest(FORECAST);
  await pickCity(page, row, 'Ankara');
  expect((await req).url()).toContain('latitude=39.9334');
});

for (const [label, field] of [
  ['Temperature (°C)', 'Temperature'],
  ['Humidity (%)', 'Humidity'],
  ['Wind speed (km/h)', 'Wind speed'],
  ['Precipitation (mm/h)', 'Precipitation'],
]) {
  test(`queries ${field} on its own`, async ({ panelEditPage, readProvisionedDataSource, page }) => {
    const row = await openEditor(panelEditPage, readProvisionedDataSource);
    await pickMetrics(page, row, [label]);
    await expect(panelEditPage.panel.locator).toContainText(field);
    for (const other of ['Temperature', 'Humidity', 'Wind speed', 'Precipitation'].filter((f) => f !== field)) {
      await expect(panelEditPage.panel.locator).not.toContainText(other);
    }
  });
}

test('multi-metric selection returns several series', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  await pickMetrics(page, row, ['Temperature (°C)', 'Precipitation (mm/h)']);
  await expect(panelEditPage.panel.locator).toContainText('Temperature');
  await expect(panelEditPage.panel.locator).toContainText('Precipitation');
  await expect(panelEditPage.panel.locator).not.toContainText('Humidity');
});

test('custom coordinates are sent to the API', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  await pickCity(page, row, 'Custom Location');
  await row.getByTestId('query-latitude').fill('37.5');
  await row.getByTestId('query-longitude').fill('15.1');
  const req = page.waitForRequest(FORECAST);
  await row.getByTestId('query-latitude').focus();
  await row.getByTestId('query-latitude').blur();
  const url = (await req).url();
  expect(url).toContain('latitude=37.5');
  expect(url).toContain('longitude=15.1');
});

test('invalid coordinates show a validation error', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  await pickCity(page, row, 'Custom Location');
  await row.getByTestId('query-latitude').fill('200');
  await row.getByTestId('query-latitude').blur();
  await expect(row.getByText('Latitude must be between -90 and 90')).toBeVisible();
});

test('changing the time range changes the requested dates', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  await openEditor(panelEditPage, readProvisionedDataSource);
  const req = page.waitForRequest(FORECAST);
  await panelEditPage.timeRange.set({ from: 'now-3d', to: 'now' });
  const startDate = new URL((await req).url(), 'http://x').searchParams.get('start_date');
  const expected = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  expect(startDate).toBe(expected);
});

test('API errors are shown instead of crashing', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  await page.route(FORECAST, (route) => route.fulfill({ status: 429, body: '{}' }));
  const row = await openEditor(panelEditPage, readProvisionedDataSource);
  await pickCity(page, row, 'Paris');
  await expect(page.getByText(/rate limit/i).first()).toBeVisible();
});
