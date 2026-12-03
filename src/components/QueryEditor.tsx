import React, { ChangeEvent } from 'react';
import { InlineField, Input, MultiSelect, Select, Stack, Text } from '@grafana/ui';
import { QueryEditorProps, SelectableValue } from '@grafana/data';
import { DataSource } from '../datasource';
import { ALL_METRICS, AUTHOR_LINE, CITIES, CityKey, METRICS, MetricKey, WeatherOptions, WeatherQuery } from '../types';

type Props = QueryEditorProps<DataSource, WeatherQuery, WeatherOptions>;

const cityOptions: Array<SelectableValue<CityKey>> = [
  ...Object.entries(CITIES).map(([value, c]) => ({ value: value as CityKey, label: c.label })),
  { value: 'custom', label: 'Custom Location' },
];
const metricOptions: Array<SelectableValue<MetricKey>> = ALL_METRICS.map((m) => ({ value: m, label: METRICS[m].label }));

export function QueryEditor({ query, onChange, onRunQuery }: Props) {
  const city: CityKey = query.city ?? 'istanbul';
  const metrics = query.metrics ?? ALL_METRICS;

  const change = (patch: Partial<WeatherQuery>, run = true) => {
    onChange({ ...query, ...patch });
    if (run) {
      onRunQuery();
    }
  };

  const latInvalid = city === 'custom' && !(Number(query.latitude) >= -90 && Number(query.latitude) <= 90);
  const lonInvalid = city === 'custom' && !(Number(query.longitude) >= -180 && Number(query.longitude) <= 180);

  return (
    <Stack direction="column" gap={1}>
      <Stack direction="row" gap={1} wrap="wrap">
        <InlineField label="City" labelWidth={10}>
          <Select
            inputId="query-city"
            aria-label="City"
            width={22}
            options={cityOptions}
            value={city}
            onChange={(v) => {
              const key = v.value as CityKey;
              if (key === 'custom') {
                const base = CITIES[city === 'custom' ? 'istanbul' : city];
                change({ city: key, latitude: query.latitude ?? base.lat, longitude: query.longitude ?? base.lon });
              } else {
                change({ city: key });
              }
            }}
          />
        </InlineField>
        {city === 'custom' && (
          <>
            <InlineField label="Latitude" labelWidth={12} invalid={latInvalid} error="Latitude must be between -90 and 90">
              <Input
                id="query-latitude"
                data-testid="query-latitude"
                type="number"
                width={14}
                value={query.latitude ?? ''}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  change({ latitude: e.target.value === '' ? undefined : Number(e.target.value) }, false)
                }
                onBlur={() => onRunQuery()}
              />
            </InlineField>
            <InlineField label="Longitude" labelWidth={12} invalid={lonInvalid} error="Longitude must be between -180 and 180">
              <Input
                id="query-longitude"
                data-testid="query-longitude"
                type="number"
                width={14}
                value={query.longitude ?? ''}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  change({ longitude: e.target.value === '' ? undefined : Number(e.target.value) }, false)
                }
                onBlur={() => onRunQuery()}
              />
            </InlineField>
          </>
        )}
      </Stack>
      <InlineField label="Metrics" labelWidth={10} grow invalid={metrics.length === 0} error="Select at least one metric">
        <MultiSelect
          inputId="query-metrics"
          aria-label="Metrics"
          options={metricOptions}
          value={metrics}
          onChange={(v) => change({ metrics: v.map((o) => o.value as MetricKey) })}
        />
      </InlineField>
      <Text color="secondary" italic data-testid="author-line">
        {AUTHOR_LINE}
      </Text>
    </Stack>
  );
}
