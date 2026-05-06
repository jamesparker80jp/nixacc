const API_BASE = "https://api.seranking.com/v1";

function getApiKey(): string | null {
  return process.env.SERANKING_API_KEY || null;
}

export function isSeRankingConfigured(): boolean {
  return !!getApiKey();
}

interface KeywordVolumeResult {
  keyword: string;
  volume: number | null;
}

export async function fetchKeywordVolumes(keywords: string[]): Promise<KeywordVolumeResult[]> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("SERANKING_API_KEY is not configured");
  }

  if (keywords.length === 0) return [];

  const results: KeywordVolumeResult[] = [];
  const BATCH_SIZE = 1000;

  for (let i = 0; i < keywords.length; i += BATCH_SIZE) {
    const batch = keywords.slice(i, i + BATCH_SIZE);

    const formData = new FormData();
    for (const kw of batch) {
      formData.append("keywords[]", kw);
    }
    formData.append("cols", "keyword,volume");
    formData.append("sort", "volume");
    formData.append("sort_order", "desc");

    const response = await fetch(`${API_BASE}/keywords/export?source=us`, {
      method: "POST",
      headers: {
        "Authorization": `Token ${apiKey}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`SE Ranking API error ${response.status}: ${text}`);
    }

    const data = await response.json();

    if (Array.isArray(data)) {
      for (const item of data) {
        results.push({
          keyword: item.keyword || "",
          volume: typeof item.volume === "number" ? item.volume : null,
        });
      }
    }
  }

  return results;
}

export interface KeywordMetrics {
  keyword: string;
  volume: number;
  difficulty: number;
  cpc: number;
  found: boolean;
}

export async function getKeywordMetrics(
  keywords: string[],
  countryCode = "us"
): Promise<Map<string, KeywordMetrics>> {
  const apiKey = getApiKey();
  if (!apiKey || keywords.length === 0) return new Map();

  try {
    const formData = new FormData();
    for (const kw of keywords) {
      formData.append("keywords[]", kw);
    }
    formData.append("cols", "keyword,volume,difficulty,cpc");

    const res = await fetch(
      `${API_BASE}/keywords/export?source=${countryCode}`,
      {
        method: "POST",
        headers: { Authorization: `Token ${apiKey}` },
        body: formData,
      }
    );

    if (!res.ok) {
      console.warn(`[seranking] API error ${res.status}: ${await res.text()}`);
      return new Map();
    }

    const data: Array<{
      is_data_found: boolean;
      keyword: string;
      volume?: number;
      difficulty?: number;
      cpc?: number;
    }> = await res.json();

    const result = new Map<string, KeywordMetrics>();
    for (const row of data) {
      result.set(row.keyword.toLowerCase(), {
        keyword: row.keyword,
        volume: row.is_data_found ? (row.volume ?? 0) : 0,
        difficulty: row.difficulty ?? 0,
        cpc: row.cpc ?? 0,
        found: row.is_data_found,
      });
    }
    return result;
  } catch (err) {
    console.warn("[seranking] Failed to fetch keyword metrics:", err);
    return new Map();
  }
}

export function volumeToUpvotes(volume: number): number {
  if (volume <= 0) return 0;
  if (volume < 100) return Math.max(10, Math.round(volume / 2));
  if (volume < 1_000) return Math.round(50 + (volume - 100) * (150 / 900));
  if (volume < 10_000) return Math.round(200 + (volume - 1_000) * (800 / 9_000));
  if (volume < 100_000) return Math.round(1_000 + (volume - 10_000) * (1_000 / 90_000));
  if (volume < 1_000_000) return Math.round(2_000 + (volume - 100_000) * (1_000 / 900_000));
  if (volume < 10_000_000) return Math.round(3_000 + (volume - 1_000_000) * (1_000 / 9_000_000));
  return Math.min(5_000, Math.round(4_000 + (volume - 10_000_000) * (1_000 / 90_000_000)));
}
