
export type MetricType =
  | 'temperature'
  | 'humidity'
  | 'wind'
  | 'precipitation'
  | 'unknown';

export type RiskLevel =
  | 'low'
  | 'moderate'
  | 'high'
  | 'critical';

export interface EnvironmentalMeasurement {
  name: string;
  unit: string;
  value: number;
  predictedValue?: number;
}

export interface MetricRisk {
  name: string;
  metric: MetricType;
  unit: string;
  value: number;
  score: number;
  level: RiskLevel;
  explanation: string;
}

export interface RiskReport {
  current: MetricRisk[];
  predicted: MetricRisk[];
  currentScore: number | null;
  predictedScore: number | null;
  currentLevel: RiskLevel | null;
  predictedLevel: RiskLevel | null;
  riskChange: number | null;
  evaluatedMetrics: number;
  ignoredMetrics: string[];
  insights: string[];
}

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#73BF69',
  moderate: '#FFB357',
  high: '#F2495C',
  critical: '#E02F44',
};

// Identify supported environmental measurements.

export function identifyMetric(
  name: string,
  unit: string
): MetricType {
  const normalizedName = name.toLowerCase();
  const normalizedUnit = unit.toLowerCase().trim();

  if (
    /temperature|temp|sıcaklık|sicaklik/.test(
      normalizedName
    ) ||
    ['celsius', 'fahrenheit', 'kelvin',
      '°c', '°f'].includes(normalizedUnit)
  ) {
    return 'temperature';
  }

  if (
    /humidity|nem|relative humidity/.test(
      normalizedName
    )
  ) {
    return 'humidity';
  }

  if (
    /wind speed|windspeed|wind_speed|rüzgar|ruzgar/.test(
      normalizedName
    ) ||
    normalizedName === 'wind'
  ) {
    return 'wind';
  }

  if (
    /precipitation|rainfall|rain_rate|rain rate|yağış|yagis/.test(
      normalizedName
    )
  ) {
    return 'precipitation';
  }

  return 'unknown';
}

// Convert measurements into supported standard units.

export function normalizeMeasurement(
  metric: MetricType,
  value: number,
  unit: string
): { value: number; unit: string } | null {
  if (!Number.isFinite(value)) {
    return null;
  }

  const u = unit.toLowerCase().trim();

  switch (metric) {
    case 'temperature': {
      let celsius: number;

      if (['celsius', '°c', 'c', 'cel'].includes(u)) {
        celsius = value;
      } else if (
        ['fahrenheit', '°f', 'f', 'fah'].includes(u)
      ) {
        celsius = (value - 32) * 5 / 9;
      } else if (['kelvin', 'k'].includes(u)) {
        celsius = value - 273.15;
      } else {
        return null;
      }

      if (celsius < -273.15) {
        return null;
      }

      return { value: celsius, unit: '°C' };
    }

    case 'humidity': {
      let humidity: number;

      if (['percent', '%'].includes(u)) {
        humidity = value;
      } else if (u === 'percentunit') {
        humidity = value * 100;
      } else {
        return null;
      }

      if (humidity < 0 || humidity > 100) {
        return null;
      }

      return { value: humidity, unit: '%' };
    }

    case 'wind': {
      let speed: number;

      if (['km/h', 'kmh', 'velocitykmh'].includes(u)) {
        speed = value;
      } else if (
        ['m/s', 'ms', 'velocityms'].includes(u)
      ) {
        speed = value * 3.6;
      } else if (
        ['mph', 'velocitymph'].includes(u)
      ) {
        speed = value * 1.609344;
      } else if (
        ['knots', 'knot', 'kt'].includes(u)
      ) {
        speed = value * 1.852;
      } else {
        return null;
      }

      if (speed < 0) {
        return null;
      }

      return { value: speed, unit: 'km/h' };
    }

    case 'precipitation': {
      let rainfall: number;

      if (['mm/h', 'mm/hr', 'mmh'].includes(u)) {
        rainfall = value;
      } else if (['in/h', 'in/hr'].includes(u)) {
        rainfall = value * 25.4;
      } else {
        return null;
      }

      if (rainfall < 0) {
        return null;
      }

      return { value: rainfall, unit: 'mm/h' };
    }

    default:
      return null;
  }
}

// Convert a heuristic score into a risk category.

export function getRiskLevel(
  score: number
): RiskLevel {
  if (score >= 85) {
    return 'critical';
  }

  if (score >= 65) {
    return 'high';
  }

  if (score >= 35) {
    return 'moderate';
  }

  return 'low';
}

// Educational temperature risk rules.

function temperatureScore(value: number): number {
  if (value >= 40 || value <= -20) {
    return 95;
  }

  if (value >= 35 || value <= -10) {
    return 75;
  }

  if (value >= 30 || value <= 0) {
    return 50;
  }

  if (value >= 27 || value <= 5) {
    return 25;
  }

  return 10;
}

// Educational humidity risk rules.

function humidityScore(value: number): number {
  if (value >= 95 || value <= 10) {
    return 70;
  }

  if (value >= 85 || value <= 20) {
    return 50;
  }

  if (value >= 70 || value <= 30) {
    return 35;
  }

  return 10;
}

// Educational wind-speed risk rules.

function windScore(value: number): number {
  if (value >= 100) {
    return 95;
  }

  if (value >= 65) {
    return 80;
  }

  if (value >= 40) {
    return 55;
  }

  if (value >= 25) {
    return 35;
  }

  return 10;
}

// Educational precipitation intensity rules.

function precipitationScore(value: number): number {
  if (value >= 30) {
    return 95;
  }

  if (value >= 15) {
    return 75;
  }

  if (value >= 5) {
    return 50;
  }

  if (value >= 2) {
    return 35;
  }

  return 5;
}

function calculateMetricScore(
  metric: MetricType,
  value: number
): number {
  switch (metric) {
    case 'temperature':
      return temperatureScore(value);

    case 'humidity':
      return humidityScore(value);

    case 'wind':
      return windScore(value);

    case 'precipitation':
      return precipitationScore(value);

    default:
      return 0;
  }
}

function explainMetric(
  metric: MetricType,
  value: number,
  level: RiskLevel
): string {
  switch (metric) {
    case 'temperature':
      if (level === 'low') {
        return 'Temperature is within the lower-risk demo range.';
      }

      return value >= 27
        ? 'Elevated temperature increases the estimated heat-related score.'
        : 'Low temperature increases the estimated cold-related score.';

    case 'humidity':
      if (level === 'low') {
        return 'Humidity is within the lower-risk demo range.';
      }

      return value >= 70
        ? 'Elevated humidity may contribute to uncomfortable conditions.'
        : 'Low humidity may contribute to dry environmental conditions.';

    case 'wind':
      return level === 'low'
        ? 'Wind speed is within the lower-risk demo range.'
        : 'Elevated wind speed increases the estimated environmental score.';

    case 'precipitation':
      return level === 'low'
        ? 'Precipitation intensity is relatively low.'
        : 'Elevated precipitation intensity increases the estimated risk score.';

    default:
      return 'Unsupported environmental measurement.';
  }
}

// Evaluate a single environmental measurement.

export function evaluateMetricRisk(
  name: string,
  unit: string,
  value: number
): MetricRisk | null {
  const metric = identifyMetric(name, unit);

  if (metric === 'unknown') {
    return null;
  }

  const normalized = normalizeMeasurement(
    metric,
    value,
    unit
  );

  if (!normalized) {
    return null;
  }

  const score = calculateMetricScore(
    metric,
    normalized.value
  );

  const level = getRiskLevel(score);

  return {
    name,
    metric,
    value: normalized.value,
    unit: normalized.unit,
    score,
    level,
    explanation: explainMetric(
      metric,
      normalized.value,
      level
    ),
  };
}

// Overall score uses the highest individual risk.
// This prevents a dangerous value from being hidden
// by averaging it with lower-risk measurements.

export function calculateOverallRisk(
  risks: MetricRisk[]
): number | null {
  if (risks.length === 0) {
    return null;
  }

  return Math.max(
    ...risks.map((risk) => risk.score)
  );
}

// Generate readable rule-based explanations.

export function generateRiskInsights(
  current: MetricRisk[],
  predicted: MetricRisk[]
): string[] {
  const insights: string[] = [];

  if (current.length === 0) {
    return [
      'No supported environmental measurements with valid units were found.',
    ];
  }

  const ranked = [...current].sort(
    (a, b) => b.score - a.score
  );

  const highest = ranked[0];

  insights.push(
    `${highest.name} has the highest current ` +
    `risk score (${highest.score}/100).`
  );

  const elevated = current.filter(
    (risk) =>
      risk.level === 'high' ||
      risk.level === 'critical'
  );

  if (elevated.length > 0) {
    insights.push(
      `Elevated risk scores detected in: ` +
      elevated.map((risk) => risk.name).join(', ') +
      '.'
    );
  }

  if (predicted.length > 0) {
    const comparableCurrent = current.filter(
      (risk) =>
        predicted.some(
          (item) =>
            item.name === risk.name &&
            item.metric === risk.metric
        )
    );

    const now = calculateOverallRisk(
      comparableCurrent
    );

    const future = calculateOverallRisk(
      predicted
    );

    if (now !== null && future !== null) {
      const change = future - now;

      if (change > 0) {
        insights.push(
          `Forecasted measurements indicate an ` +
          `increase of ${change} risk points.`
        );
      } else if (change < 0) {
        insights.push(
          `Forecasted measurements indicate a ` +
          `decrease of ${Math.abs(change)} risk points.`
        );
      } else {
        insights.push(
          'Forecasted measurements remain in the same overall risk category.'
        );
      }
    }
  }

  insights.push(
    'Scores are educational rule-based estimates, ' +
    'not official meteorological warnings.'
  );

  return insights;
}

// Main environmental risk analysis engine.

export function analyzeEnvironmentalRisk(
  measurements: EnvironmentalMeasurement[]
): RiskReport {
  const current: MetricRisk[] = [];
  const predicted: MetricRisk[] = [];
  const ignoredMetrics: string[] = [];

  for (const measurement of measurements) {
    const currentRisk = evaluateMetricRisk(
      measurement.name,
      measurement.unit,
      measurement.value
    );

    if (!currentRisk) {
      ignoredMetrics.push(measurement.name);
      continue;
    }

    current.push(currentRisk);

    if (measurement.predictedValue !== undefined) {
      const predictedRisk = evaluateMetricRisk(
        measurement.name,
        measurement.unit,
        measurement.predictedValue
      );

      if (predictedRisk) {
        predicted.push(predictedRisk);
      }
    }
  }

  const currentScore = calculateOverallRisk(current);

  const predictedScore = calculateOverallRisk(
    predicted
  );

  const comparableCurrent = current.filter(
    (risk) =>
      predicted.some(
        (item) =>
          item.name === risk.name &&
          item.metric === risk.metric
      )
  );

  const comparableScore = calculateOverallRisk(
    comparableCurrent
  );

  return {
    current,
    predicted,
    currentScore,
    predictedScore,

    currentLevel:
      currentScore === null
        ? null
        : getRiskLevel(currentScore),

    predictedLevel:
      predictedScore === null
        ? null
        : getRiskLevel(predictedScore),

    riskChange:
      comparableScore !== null &&
      predictedScore !== null
        ? predictedScore - comparableScore
        : null,

    evaluatedMetrics: current.length,

    ignoredMetrics,

    insights: generateRiskInsights(
      current,
      predicted
    ),
  };
}
