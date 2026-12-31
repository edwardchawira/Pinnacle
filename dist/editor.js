import { api } from './booking.js'
import { schema } from './content.js?v=336e1da9'

const find = selector => document.querySelector(selector)
const fields = find('#fields')
const save = find('#save')
const status = find('#editor-status')
const history = find('#history')

function element(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
const button = (label, onclick) => element('button', { type: 'button', textContent: label, onclick })

function blank(field) {
  switch (field.type) {
    case 'group': return Object.fromEntries(Object.entries(field.fields).map(([key, child]) => [key, blank(child)]))
    case 'list': return Array.from({ length: field.min }, () => blank(field.item))
    case 'number': return field.min
    case 'select': return Object.keys(field.options)[0]
    case 'id': return field.prefix + '-' + crypto.randomUUID().slice(0, 8)
    default: return ''
  }
}

// Shrinks a photo in the browser so uploads are quick and pages stay fast.
async function prepare(file, transparent) {
  let picture
  try {
    picture = await createImageBitmap(file)
  } catch {
    throw new Error('This photo could not be opened. Use a JPG or PNG.')
  }
  const scale = Math.min(1, 1800 / Math.max(picture.width, picture.height))
  const canvas = element('canvas', { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) })
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height)
  const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, .84))
  let blob = await encode('image/webp')
  // Safari cannot write WebP, so it falls back to PNG for logos and JPEG for photos.
  if (blob?.type !== 'image/webp') blob = await encode(transparent ? 'image/png' : 'image/jpeg')
  if (!blob) throw new Error('This photo could not be prepared. Try a smaller one.')
  if (blob.size > 3145728) throw new Error('Choose a smaller photo.')
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
  return url.slice(url.indexOf(',') + 1)
}

export function createEditor(run) {
  let content
  let version
  let dirty = false
  let uploads = 0

  function setDirty(value) {
    dirty = value
    status.textContent = value ? 'Unsaved changes' : ''
  }
  addEventListener('beforeunload', event => { if (dirty) event.preventDefault() })

  function control(field, value, set) {
    const change = next => {
      set(next)
      setDirty(true)
    }
    if (field.type === 'image') return photo(field, value, change)
    let input
    if (field.type === 'lines') {
      input = element('textarea', { value, rows: 2, maxLength: field.max })
    } else if (field.type === 'select') {
      input = element('select', {}, ...Object.entries(field.options).map(([key, label]) => new Option(label, key)))
      input.value = value
    } else {
      input = element('input', { type: field.type, value })
      if (field.type === 'number') Object.assign(input, { min: field.min, max: field.max, step: field.step })
      else if (field.max) input.maxLength = field.max
    }
    input.oninput = () => change(field.type === 'number' ? input.valueAsNumber : input.value)
    return element('label', { className: field.type === 'lines' ? 'edit-wide' : '' }, field.label, input)
  }

  function photo(field, value, change) {
    const preview = element('img', { alt: '', hidden: !value })
    if (value) preview.src = value
    const input = element('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' })
    input.onchange = () => {
      const [file] = input.files
      if (!file) return
      uploads++
      save.disabled = true
      run(input, async () => {
        try {
          const { src } = await api('upload', { image: await prepare(file, field.transparent) })
          change(src)
          preview.src = src
          preview.hidden = false
          return 'Photo added. Save changes to publish it.'
        } finally {
          input.value = ''
          save.disabled = --uploads > 0
        }
      })
    }
    return element('label', { className: 'edit-photo' }, field.label, preview, input)
  }

  function group(field, value) {
    const box = element('div', { className: 'edit-fields' })
    if (field.hint) box.append(element('p', { className: 'edit-hint edit-wide', textContent: field.hint }))
    for (const [key, child] of Object.entries(field.fields)) {
      if (child.type === 'id') continue
      box.append(child.type === 'list' ? list(child, value[key]) : control(child, value[key], next => { value[key] = next }))
    }
    return box
  }

  function list(field, items) {
    const box = element('fieldset', { className: 'edit-list edit-wide' })
    const fixed = field.min === field.max
    const simple = field.item.type !== 'group'
    const name = field.item.label

    function draw(openIndex) {
      box.replaceChildren(element('legend', { textContent: field.label }))
      if (field.hint) box.append(element('p', { className: 'edit-hint', textContent: field.hint }))
      const update = index => {
        setDirty(true)
        draw(index)
      }
      items.forEach((item, index) => {
        const title = () => items[index].tab || items[index].name || items[index].question || items[index].alt || name + ' ' + (index + 1)
        const move = by => {
          items.splice(index + by, 0, ...items.splice(index, 1))
          update(index + by)
        }
        const tools = []
        if (index > 0) tools.push(button('↑', () => move(-1)))
        if (index < items.length - 1) tools.push(button('↓', () => move(1)))
        for (const tool of tools) tool.ariaLabel = 'Move ' + (simple ? item : title()) + (tool.textContent === '↑' ? ' up' : ' down')
        if (!fixed && items.length > field.min) {
          tools.push(button('REMOVE', () => {
            if (!simple && !confirm('Remove ' + title() + '?')) return
            items.splice(index, 1)
            update()
          }))
        }
        if (simple) {
          const input = element('input', { value: item, maxLength: field.item.max, ariaLabel: name + ' ' + (index + 1) })
          input.oninput = () => {
            items[index] = input.value
            setDirty(true)
          }
          box.append(element('div', { className: 'edit-row' }, input, ...tools))
          return
        }
        const summary = element('summary', { textContent: title() })
        const body = group(field.item, item)
        body.addEventListener('input', () => { summary.textContent = title() })
        if (tools.length) body.append(element('div', { className: 'edit-tools edit-wide' }, ...tools))
        box.append(element('details', { className: 'edit-item', open: index === openIndex }, summary, body))
      })
      if (!fixed && items.length < field.max) {
        box.append(element('div', { className: 'edit-tools' }, button('+ ADD ' + name.toUpperCase(), () => {
          items.push(blank(field.item))
          update(items.length - 1)
        })))
      }
    }
    draw()
    return box
  }

  function draw() {
    const open = new Set([...fields.children].filter(node => node.open).map(node => node.dataset.section))
    fields.replaceChildren(...Object.entries(schema.fields).map(([key, field]) => {
      const body = field.type === 'list'
        ? element('div', { className: 'edit-fields' }, list(field, content[key])) : group(field, content[key])
      const section = element('details', { className: 'edit-section', open: open.has(key) },
        element('summary', { textContent: field.label }), body)
      section.dataset.section = key
      return section
    }))
  }

  function drawHistory(versions) {
    history.replaceChildren(new Option('Choose a version', ''), ...versions.map(item => new Option(
      new Date(item.saved_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' }) +
        (item.version === version ? ' (current)' : ''), item.version)), new Option('Original website', '0'))
  }

  const canLeave = () => !dirty || confirm('You have unsaved changes. Discard them?')

  history.onchange = () => {
    const wanted = history.value
    history.value = ''
    if (!wanted || !canLeave()) return
    run(history, async () => {
      content = (await api('editor?version=' + wanted)).content
      draw()
      setDirty(true)
      return 'Earlier version loaded. Save changes to publish it.'
    })
  }

  save.onclick = () => run(save, async () => {
    const sent = JSON.stringify(content)
    const result = await api('save', { content, version })
    version = result.version
    drawHistory(result.history)
    // Keep anything typed while the save was in progress.
    if (JSON.stringify(content) === sent) {
      content = result.content
      draw()
      setDirty(false)
    }
    return 'Changes published.'
  })

  return {
    canLeave,
    reset() {
      content = undefined
      fields.replaceChildren()
      setDirty(false)
    },
    async open() {
      if (dirty) return
      const loaded = await api('editor')
      ;({ content, version } = loaded)
      find('#editor-setup').hidden = loaded.ready
      save.hidden = !loaded.ready
      drawHistory(loaded.history)
      draw()
    }
  }
}
