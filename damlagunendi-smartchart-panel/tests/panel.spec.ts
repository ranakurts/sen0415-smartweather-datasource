
import { test, expect } from '@grafana/plugin-e2e';

const dashboardFile = 'smartweather-e2e.json';

test.describe('SmartWeather AI Panel', () => {
  test('loads temperature panel successfully', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    await expect(editor.panel.locator).toContainText(
      'Developed by Damla Günendi'
    );

    await expect(editor.panel.locator).toContainText(
      'Measurements: 72'
    );
  });

  test('displays no data message', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '2',
    });

    await expect(editor.panel.locator).toContainText(
      'No data'
    );
  });

  test('displays statistics cards', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    const panel = editor.panel.locator;

    await expect(panel).toContainText('Latest value');
    await expect(panel).toContainText('Average');
    await expect(panel).toContainText('Minimum');
    await expect(panel).toContainText('Maximum');
    await expect(panel).toContainText('Measurements: 72');
    await expect(panel).toContainText('Missing: 0');
  });

  test('displays forecast controls', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    await expect(
      editor.panel.locator.getByRole('button', {
        name: 'Forecast insights',
        exact: true,
      })
    ).toBeVisible();
  });

  test('opens forecast model evaluation', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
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

    await expect(panel).toContainText(
      'Forecast model evaluation'
    );
  });

  test('opens environmental risk analysis', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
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

    await expect(
      panel.getByRole('button', {
        name: 'Risk analysis',
        exact: true,
      })
    ).toHaveCount(0);
  });

  test('displays CSV export menu', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    const menu = editor.panel.locator.getByLabel(
      'Export CSV',
      { exact: true }
    );

    await expect(menu).toBeVisible();

    await expect(
      menu.locator('option[value="measurements"]')
    ).toBeEnabled();

    await expect(
      menu.locator('option[value="forecasts"]')
    ).toBeEnabled();

    await expect(
      menu.locator('option[value="anomalies"]')
    ).toBeEnabled();
  });

  for (const category of [
    'measurements',
    'forecasts',
    'anomalies',
  ]) {
    test(`downloads ${category} CSV`, async ({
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

      const menu = editor.panel.locator.getByLabel(
        'Export CSV',
        { exact: true }
      );

      const [download] = await Promise.all([
        page.waitForEvent('download'),
        menu.selectOption(category),
      ]);

      expect(download.suggestedFilename()).toMatch(
        new RegExp(
          `^smartweather-${category}-.*\\.csv$`
        )
      );

      expect(await download.failure()).toBeNull();
    });
  }

  test('reset zoom is initially disabled', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '1',
    });

    await expect(
      editor.panel.locator.getByRole('button', {
        name: 'Reset zoom',
        exact: true,
      })
    ).toBeDisabled();
  });

  test('handles missing measurements', async ({
    gotoPanelEditPage,
    readProvisionedDashboard,
  }) => {
    const dashboard = await readProvisionedDashboard({
      fileName: dashboardFile,
    });

    const editor = await gotoPanelEditPage({
      dashboard,
      id: '4',
    });

    await expect(editor.panel.locator).toContainText(
      'Missing: 4'
    );
  });
});
