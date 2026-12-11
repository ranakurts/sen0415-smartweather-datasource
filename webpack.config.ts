import path from 'node:path';
import type { Configuration } from 'webpack';
import grafanaConfig from './.config/webpack/webpack.config.ts';
import type { Env } from './.config/webpack/webpack.config.ts';

// Extends the scaffolded config (see grafana.com/developers/plugin-tools/how-to-guides/extend-configurations).
// Only bundle this repository's own data source plugin (src/). The group partner's panel plugin lives in
// damlagunendi-smartchart-panel/ and is built from its own folder, so it must not be picked up as a nested plugin.
const config = async (env: Env): Promise<Configuration> => {
  const baseConfig = await grafanaConfig(env);
  return { ...baseConfig, entry: { module: path.resolve(process.cwd(), 'src/module.ts') } };
};

export default config;
