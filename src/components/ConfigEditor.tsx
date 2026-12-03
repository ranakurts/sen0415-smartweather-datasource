import React, { ChangeEvent, useEffect } from 'react';
import { InlineField, Input, Select, Text, Stack } from '@grafana/ui';
import { DataSourcePluginOptionsEditorProps, SelectableValue } from '@grafana/data';
import { AUTHOR_LINE, CITIES, CityKey, DEFAULT_API_BASE_URL, DEFAULT_PAST_DAYS, WeatherOptions } from '../types';

interface Props extends DataSourcePluginOptionsEditorProps<WeatherOptions> {}

const LABEL_WIDTH = 24;
const cityOptions: Array<SelectableValue<CityKey>> = Object.entries(CITIES).map(([value, c]) => ({
  value: value as CityKey,
  label: c.label,
}));

export function ConfigEditor({ options, onOptionsChange }: Props) {
  const jsonData = options.jsonData;

  // Fill in defaults the first time the page is opened so the data proxy route always has a base URL.
  useEffect(() => {
    if (!jsonData.apiBaseUrl || jsonData.defaultPastDays === undefined) {
      onOptionsChange({
        ...options,
        jsonData: {
          defaultCity: 'istanbul',
          defaultLatitude: CITIES.istanbul.lat,
          defaultLongitude: CITIES.istanbul.lon,
          ...jsonData,
          apiBaseUrl: jsonData.apiBaseUrl || DEFAULT_API_BASE_URL,
          defaultPastDays: jsonData.defaultPastDays ?? DEFAULT_PAST_DAYS,
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<WeatherOptions>) =>
    onOptionsChange({ ...options, jsonData: { ...jsonData, ...patch } });

  const numberOrUndefined = (v: string) => (v.trim() === '' ? undefined : Number(v));

  const latInvalid =
    jsonData.defaultLatitude !== undefined && !(jsonData.defaultLatitude >= -90 && jsonData.defaultLatitude <= 90);
  const lonInvalid =
    jsonData.defaultLongitude !== undefined && !(jsonData.defaultLongitude >= -180 && jsonData.defaultLongitude <= 180);

  return (
    <Stack direction="column" gap={1}>
      <InlineField label="API Base URL" labelWidth={LABEL_WIDTH} tooltip="Open-Meteo forecast API base URL">
        <Input
          id="config-api-base-url"
          data-testid="config-api-base-url"
          width={50}
          value={jsonData.apiBaseUrl ?? ''}
          placeholder={DEFAULT_API_BASE_URL}
          onChange={(e: ChangeEvent<HTMLInputElement>) => update({ apiBaseUrl: e.target.value })}
        />
      </InlineField>
      <InlineField label="Default city" labelWidth={LABEL_WIDTH}>
        <Select
          inputId="config-default-city"
          width={30}
          options={cityOptions}
          value={jsonData.defaultCity ?? 'istanbul'}
          onChange={(v) => {
            const key = v.value as Exclude<CityKey, 'custom'>;
            update({ defaultCity: key, defaultLatitude: CITIES[key].lat, defaultLongitude: CITIES[key].lon });
          }}
        />
      </InlineField>
      <InlineField label="Default latitude" labelWidth={LABEL_WIDTH} invalid={latInvalid} error="Must be between -90 and 90">
        <Input
          id="config-default-latitude"
          data-testid="config-default-latitude"
          type="number"
          width={30}
          value={jsonData.defaultLatitude ?? ''}
          onChange={(e: ChangeEvent<HTMLInputElement>) => update({ defaultLatitude: numberOrUndefined(e.target.value) })}
        />
      </InlineField>
      <InlineField label="Default longitude" labelWidth={LABEL_WIDTH} invalid={lonInvalid} error="Must be between -180 and 180">
        <Input
          id="config-default-longitude"
          data-testid="config-default-longitude"
          type="number"
          width={30}
          value={jsonData.defaultLongitude ?? ''}
          onChange={(e: ChangeEvent<HTMLInputElement>) => update({ defaultLongitude: numberOrUndefined(e.target.value) })}
        />
      </InlineField>
      <InlineField
        label="Default history (days)"
        labelWidth={LABEL_WIDTH}
        tooltip="Suggested dashboard time range for new panels"
      >
        <Input
          id="config-default-past-days"
          data-testid="config-default-past-days"
          type="number"
          min={1}
          max={92}
          width={30}
          value={jsonData.defaultPastDays ?? DEFAULT_PAST_DAYS}
          onChange={(e: ChangeEvent<HTMLInputElement>) => update({ defaultPastDays: numberOrUndefined(e.target.value) })}
        />
      </InlineField>
      <Text color="secondary" italic data-testid="author-line">
        {AUTHOR_LINE} · Weather data by Open-Meteo.com (CC BY 4.0)
      </Text>
    </Stack>
  );
}
