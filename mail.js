import nodemailer from 'nodemailer'

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const time = hour => hour === 24 ? '00:00' : String(hour).padStart(2, '0') + ':00'

export function paymentRequest(booking, settings) {
  const date = new Date(booking.date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London'
  })
  const rows = [
    ['Room', booking.room],
    ...(booking.session ? [['Session', booking.session]] : []),
    ['Date', date],
    ['Time', time(booking.start) + '–' + time(booking.end) + ' UK time'],
    ['Amount due', '£' + booking.total.toFixed(2)],
    ['Account name', settings.account],
    ['Sort code', settings.sortCode],
    ['Account number', settings.number],
    ['Payment reference', booking.id]
  ]
  const intro = 'Hi ' + booking.name + ', please pay by bank transfer to secure your studio session.'
  const note = 'Use the exact payment reference so we can match your transfer. Your booking is awaiting payment and studio confirmation.'
  const address = 'Pinnacle Sound Studios, Unit 4 Robinson Industrial Estate, Shaftesbury Street, Derby, DE23 8NL'
  const text = ['Pinnacle Studios — Payment request', intro, ...rows.map(([key, value]) => key + ': ' + value), note, address].join('\n\n')
  const details = rows.map(([key, value]) => `<tr><td style="padding:11px 0;border-bottom:1px solid #ddd">${key}</td><td style="padding:11px 0;text-align:right;border-bottom:1px solid #ddd"><strong>${escape(value)}</strong></td></tr>`).join('')
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#efefef;color:#111;font:16px Arial,sans-serif">
    <div style="max-width:580px;margin:auto;background:white">
      <div style="background:#111;color:#fff;padding:26px;font-size:24px;font-weight:900">PINNACLE<span style="color:#ff5a36">.</span></div>
      <div style="padding:22px 26px;background:#ff5a36"><strong>PAYMENT REQUEST</strong><h1 style="margin:8px 0">£${booking.total.toFixed(2)} by bank transfer</h1></div>
      <div style="padding:26px;line-height:1.5"><p>${escape(intro)}</p><table style="width:100%;border-collapse:collapse">${details}</table>
        <p>${note}</p><small>${address}</small></div>
    </div></body></html>`
  return { to: booking.email, subject: 'Pinnacle Studios payment request — ' + booking.id, text, html }
}

export function transport(settings) {
  return nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465,
    requireTLS: true, auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
  }, { from: { name: 'Pinnacle Studios', address: settings.from } })
}
