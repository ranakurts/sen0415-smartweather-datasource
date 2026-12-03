import { test, expect } from '@grafana/plugin-e2e';
import { WeatherOptions } from '../src/types';

const FORECAST = /\/openmeteo\/forecast\?/;

test('config editor shows fields, defaults and the author name', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource<WeatherOptions>({ fileName: 'datasources.yml' });
  await createDataSourceConfigPage({ type: ds.type });
  await expect(page.getByTestId('config-api-base-url')).toHaveValue('https://api.open-meteo.com/v1', { timeout: 30000 });
  await expect(page.getByTestId('config-default-latitude')).toHaveValue('41.0082');
  await expect(page.getByTestId('config-default-longitude')).toHaveValue('28.9784');
  await expect(page.getByTestId('config-default-past-days')).toHaveValue('7');
  await expect(page.getByText('Developed by Rana Neslihan Kurt').first()).toBeVisible();
});

test('"Save & test" succeeds against the real Open-Meteo API', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource<WeatherOptions>({ fileName: 'datasources.yml' });
  await createDataSourceConfigPage({ type: ds.type });
  await page.getByRole('button', { name: /save & test/i }).click();
  await expect(page.getByText('Successfully connected to Open-Meteo API.')).toBeVisible({ timeout: 30000 });
});

test('"Save & test" shows a readable error when the API is unreachable', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource<WeatherOptions>({ fileName: 'datasources.yml' });
  await createDataSourceConfigPage({ type: ds.type });
  await page.route(FORECAST, (route) => route.fulfill({ status: 503, body: 'down' }));
  await page.getByRole('button', { name: /save & test/i }).click();
  await expect(page.getByText(/Open-Meteo server error/)).toBeVisible({ timeout: 30000 });
});
