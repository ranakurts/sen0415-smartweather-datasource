import { test, expect } from '@grafana/plugin-e2e';

const dashboardFile = 'smartweather-e2e.json';

test.describe('SmartWeather Advanced Chart Tests', () => {

  test('renders line chart', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    await expect(page.getByTestId('weather-chart')).toBeVisible();
    await expect(page.getByTestId('weather-line')).toHaveCount(1);
    await expect(page.getByTestId('weather-area')).toHaveCount(0);
    await expect(page.getByTestId('weather-bar')).toHaveCount(0);
  });

  test('switches to bar chart', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    await page.getByRole('group', { name: 'Chart type' })
      .getByRole('radio', { name: 'Bar', exact: true }).check();

    await expect(page.getByTestId('weather-bar')).toHaveCount(72);
    await expect(page.getByTestId('weather-line')).toHaveCount(0);
    await expect(page.getByTestId('weather-area')).toHaveCount(0);
  });

  test('switches to area chart', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    await page.getByRole('group', { name: 'Chart type' })
      .getByRole('radio', { name: 'Area', exact: true }).check();

    await expect(page.getByTestId('weather-area')).toHaveCount(1);
    await expect(page.getByTestId('weather-line')).toHaveCount(1);
    await expect(page.getByTestId('weather-bar')).toHaveCount(0);
  });

  test('toggles moving average', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const average = page.getByTestId('weather-moving-average');
    const toggle = page.getByRole('switch', {
      name: 'Show moving average',
      exact: true,
    });

    await expect(average).toHaveCount(1);

    await toggle.press('Space');
    await expect(average).toHaveCount(0);

    await toggle.press('Space');
    await expect(average).toHaveCount(1);
  });

  test('toggles anomaly markers', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const markers = page.getByTestId('weather-anomaly');

    const toggle = page.getByRole('switch', {
      name: 'Detect anomalies',
      exact: true,
    });

    await expect(markers.first()).toBeVisible();

    await toggle.press('Space');
    await expect(markers).toHaveCount(0);

    await toggle.press('Space');
    await expect(markers.first()).toBeVisible();
  });

  test('toggles threshold line', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const threshold = page.getByTestId('weather-threshold');

    const toggle = page.getByRole('switch', {
      name: 'Enable threshold',
      exact: true,
    });

    await expect(threshold).toHaveCount(0);

    await toggle.press('Space');
    await expect(threshold).toHaveCount(1);

    await toggle.press('Space');
    await expect(threshold).toHaveCount(0);
  });

  test('toggles measurement points', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const points = page.getByTestId('weather-point');

    const toggle = page.getByRole('switch', {
      name: 'Show data points',
      exact: true,
    });

    await expect(points).toHaveCount(0);

    await toggle.press('Space');
    await expect(points).toHaveCount(72);

    await toggle.press('Space');
    await expect(points).toHaveCount(0);
  });

  test('displays crosshair on hover', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const surface = page.getByTestId('weather-interaction');

    await expect(surface).toBeVisible();
    await surface.hover();

    await expect(
      page.getByTestId('weather-crosshair')
    ).toBeVisible();
  });

});
