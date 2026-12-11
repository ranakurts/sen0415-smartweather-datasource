import { test, expect } from '@grafana/plugin-e2e';

const dashboardFile = 'smartweather-e2e.json';

test.describe('SmartWeather Advanced Features', () => {

  test('displays tooltip measurement information', async ({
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

    const tooltip = page.getByTestId('weather-tooltip');

    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Temperature');
    await expect(tooltip).toContainText(
      'Click chart to pin this measurement'
    );
  });

  test('pins and releases tooltip', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const surface = page.getByTestId('weather-interaction');
    const tooltip = page.getByTestId('weather-tooltip');

    await expect(surface).toBeVisible();
    await surface.hover();

    await expect(tooltip).toBeVisible();

    await surface.click();

    await expect(tooltip).toContainText(
      'Pinned — Click chart to release'
    );

    const pinnedText = await tooltip.innerText();

    const bounds = await surface.boundingBox();

    if (!bounds) {
      throw new Error('Chart bounds unavailable');
    }

    await page.mouse.move(
      bounds.x + bounds.width * 0.2,
      bounds.y + bounds.height * 0.5
    );

    await expect(tooltip).toHaveText(pinnedText, { useInnerText: true });

    await page.mouse.click(
      bounds.x + bounds.width * 0.2,
      bounds.y + bounds.height * 0.5
    );

    await expect(
      tooltip.getByText(
        'Pinned — Click chart to release',
        { exact: true }
      )
    ).toHaveCount(0);
  });

  test('toggles tooltip visibility', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const surface = page.getByTestId('weather-interaction');
    const tooltip = page.getByTestId('weather-tooltip');

    const toggle = page.getByRole('switch', {
      name: 'Show tooltip',
      exact: true,
    });

    await surface.hover();
    await expect(tooltip).toBeVisible();

    await toggle.press('Space');
    await expect(toggle).not.toBeChecked();

    await surface.hover();
    await expect(tooltip).toHaveCount(0);

    await toggle.press('Space');
    await expect(toggle).toBeChecked();

    await surface.hover();
    await expect(tooltip).toBeVisible();
  });

  test('zooms by dragging and resets zoom', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const surface = page.getByTestId('weather-interaction');

    const reset = page.getByRole('button', {
      name: 'Reset zoom',
      exact: true,
    });

    await expect(surface).toBeVisible();
    await expect(reset).toBeDisabled();

    const originalPath = await page
      .getByTestId('weather-line')
      .getAttribute('d');

    expect(originalPath).toBeTruthy();

    const bounds = await surface.boundingBox();

    if (!bounds) {
      throw new Error('Chart bounds unavailable');
    }

    const startX = bounds.x + bounds.width * 0.2;
    const endX = bounds.x + bounds.width * 0.65;
    const y = bounds.y + bounds.height * 0.5;

    await page.mouse.move(startX, y);
    await page.mouse.down();

    await page.mouse.move(endX, y, {
      steps: 15,
    });

    await expect(
      page.getByTestId('weather-zoom-selection')
    ).toBeVisible();

    await page.mouse.up();

    await expect(reset).toBeEnabled();

    await expect(
      page.getByTestId('weather-zoom-selection')
    ).toHaveCount(0);

    await expect(
      page.getByTestId('weather-line')
    ).not.toHaveAttribute('d', originalPath!);

    await reset.click();

    await expect(reset).toBeDisabled();

    await expect(
      page.getByTestId('weather-line')
    ).toHaveAttribute('d', originalPath!);
  });

  test('renders forecast line and uncertainty band', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    await expect(
      page.getByTestId('weather-forecast')
    ).toBeVisible();

    await expect(
      page.getByTestId('weather-forecast-line')
    ).toHaveCount(1);

    await expect(
      page.getByTestId('weather-forecast-band')
    ).toHaveCount(1);

    await expect(
      page.getByTestId('weather-forecast-point')
    ).toHaveCount(6);
  });

  test('changes forecast duration', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const points = page.getByTestId(
      'weather-forecast-point'
    );

    const duration = page.getByRole('group', {
      name: 'Forecast duration',
      exact: true,
    });

    await expect(points).toHaveCount(6);

    await duration.getByRole('radio', {
      name: '12h',
      exact: true,
    }).check();

    await expect(points).toHaveCount(12);

    await duration.getByRole('radio', {
      name: '24h',
      exact: true,
    }).check();

    await expect(points).toHaveCount(24);

    await duration.getByRole('radio', {
      name: '6h',
      exact: true,
    }).check();

    await expect(points).toHaveCount(6);
  });

  test('toggles forecast overlay', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '1' });

    const forecast = page.getByTestId('weather-forecast');

    const toggle = page.getByRole('switch', {
      name: 'Show forecast',
      exact: true,
    });

    await expect(forecast).toBeVisible();

    await toggle.press('Space');
    await expect(forecast).toHaveCount(0);

    await toggle.press('Space');
    await expect(forecast).toBeVisible();
  });

  test('renders multiple weather series', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
    page,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    await gotoPanelEditPage({ dashboard, id: '3' });

    await expect(
      page.getByTestId('weather-chart')
    ).toBeVisible();

    await expect(
      page.getByTestId('weather-line')
    ).toHaveCount(4);

    await expect(
      page.getByTestId('weather-moving-average')
    ).toHaveCount(4);

    await expect(
      page.getByTestId('weather-forecast-line')
    ).toHaveCount(4);
  });

});
