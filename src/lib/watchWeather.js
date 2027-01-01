/** watchWeather.js — the weather for the watch, from Open-Meteo (free, no account). Only the town's name and place go there. */
const asJson = async (url) => {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error('The weather service did not answer. Try again later.')
  return answer.json()
}

/** @returns {{ name, latitude, longitude }} */
export async function findTown(name) {
  const { results } = await asJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(name)}`)
  if (!results?.length) throw new Error('This town was not found. Check the spelling.')
  const [{ name: found, latitude, longitude }] = results
  // About a kilometre: the weather is no different, and it says less about where you live
  return { name: found, latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)) }
}

// The service's numbers for the weather, and the watch's pictures
const PICTURES = [
  [0, [0]], [1, [1, 2]], [2, [3]], [3, [51, 53, 55, 56, 57]], [4, [61, 63, 80, 81]], [5, [95, 96, 99]], [6, [65, 82]], [7, [66, 67]],
  [8, [71, 77, 85]], [9, [73]], [10, [75, 86]], [14, [45, 48]],
]
export const picture = (code) => PICTURES.find(([, codes]) => codes.includes(code))?.[0] ?? 1

/** In the shape of SHAPES.weather. */
export async function weatherFor({ name, latitude, longitude }) {
  const { current, daily } = await asJson(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timeformat=unixtime&timezone=auto&forecast_days=7`)
  return {
    format: 0, now: Math.round(current.temperature_2m), place: name,
    days: daily.time.map((_, i) => ({
      day: picture(daily.weather_code[i]), night: picture(daily.weather_code[i]),
      min: Math.round(daily.temperature_2m_min[i]), max: Math.round(daily.temperature_2m_max[i]),
      sunrise: daily.sunrise[i], sunset: daily.sunset[i], humidity: i ? 0 : current.relative_humidity_2m,
    })),
  }
}
