export const clock = hour => String(hour % 24).padStart(2, '0') + ':00'
export const dateLabel = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London'
})
export function hours(select, first, last) {
  const previous = Number(select.value)
  select.replaceChildren()
  for (let hour = first; hour <= last; hour++) {
    select.add(new Option(clock(hour), hour))
  }
  if (previous >= first && previous <= last) select.value = previous
}
export async function api(path, data) {
  const response = await fetch('/api/' + path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  } : {})
  const body = await response.json()
  if (!response.ok) throw Object.assign(new Error(body.error), { status: response.status })
  return body
}
