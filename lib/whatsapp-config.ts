export function readWhatsAppConfig() {
  const {
    WHATSAPP_ACCESS_TOKEN: token,
    WHATSAPP_PHONE_NUMBER_ID: phoneId,
    WHATSAPP_TEMPLATE: template,
    WHATSAPP_TEMPLATE_LANGUAGE: language,
    WHATSAPP_GRAPH_VERSION: version,
  } = process.env

  const validToken = Boolean(token?.trim())
  const validPhone = /^\d+$/.test(phoneId ?? '')
  const validVersion = /^v\d+\.\d+$/.test(version ?? '')
  const fields = [
    { name: 'WHATSAPP_ACCESS_TOKEN', valid: validToken },
    { name: 'WHATSAPP_PHONE_NUMBER_ID', valid: validPhone },
    { name: 'WHATSAPP_TEMPLATE', valid: /^[a-z\d_]+$/.test(template ?? '') },
    { name: 'WHATSAPP_TEMPLATE_LANGUAGE', valid: /^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language ?? '') },
    { name: 'WHATSAPP_GRAPH_VERSION', valid: validVersion },
  ]
  const pending = fields.filter(({ valid }) => !valid).map(({ name }) => name)
  const sender = token && phoneId && version && validToken && validPhone && validVersion
    ? { phoneEndpoint: `https://graph.facebook.com/${version}/${phoneId}`, phoneId, token } : null
  const config = sender && template && language && pending.length === 0
    ? { ...sender, template: { name: template, language: { code: language } } } : null

  return { config, pending, sender }
}
