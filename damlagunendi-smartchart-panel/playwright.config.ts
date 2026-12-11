import type { PluginOptions } from '@grafana/plugin-e2e';
import { defineConfig } from '@playwright/test';
import baseConfig from './.config/playwright.config';

export default defineConfig<PluginOptions>(baseConfig, {
  projects: baseConfig.projects?.map((project) =>
    project.name === 'chromium'
      ? {
          ...project,
          use: {
            ...project.use,
            viewport: {
              width: 1920,
              height: 1440,
            },
            screen: {
              width: 1920,
              height: 1440,
            },
          },
        }
      : project
  ),
});
