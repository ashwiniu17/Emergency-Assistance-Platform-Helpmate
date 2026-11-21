'use strict';
const nodemailer = require('nodemailer');
const config = require('../config/env');
const logger = require('../utils/logger');
const { escapeHtml: h } = require('../utils/html');

let transporter;
const getTransporter = () => (transporter ??= nodemailer.createTransport({
  host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
  auth: { user: config.smtp.user, pass: config.smtp.pass },
}));

/** Captured messages when NODE_ENV=test, so tests can read OTPs and contact links. */
const outbox = [];

/**
 * Sends an email. Returns { delivered, error? }. `delivered` is only true when the SMTP server accepted the message;
 * with no SMTP configured (development) the email is logged and delivered=false so callers never over-claim.
 */
async function send({ to, subject, text, html }) {
  if (config.isTest) { outbox.push({ to, subject, text, html }); return { delivered: true }; }
  if (!config.smtp.configured) {
    logger.warn(`[DEV EMAIL - SMTP not configured, nothing was sent] to=${to} subject="${subject}"\n${text}`);
    return { delivered: false, error: 'Email is not configured on this server' };
  }
  try {
    await getTransporter().sendMail({ from: config.smtp.from, to, subject, text, html });
    return { delivered: true };
  } catch (err) {
    logger.error('Email send failed', { err, to });
    return { delivered: false, error: 'Email provider rejected the message' };
  }
}

const layout = (title, body) => `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0f172a">
<h2 style="color:#b91c1c;margin:0 0 16px">${h(title)}</h2>${body}
<p style="color:#64748b;font-size:12px;margin-top:32px">Sent by Helpmate. If you were not expecting this email you can ignore it.</p></div>`;

exports.send = send;
exports.outbox = outbox;

exports.sendOtp = (user, code) => send({
  to: user.email, subject: 'Your Helpmate verification code',
  text: `Hi ${user.full_name}, your Helpmate verification code is ${code}. It expires in 10 minutes.`,
  html: layout('Verify your email', `<p>Hi ${h(user.full_name)},</p><p>Your verification code is:</p>
  <p style="font-size:32px;letter-spacing:6px;font-weight:700">${h(code)}</p><p>It expires in 10 minutes.</p>`),
});

exports.sendContactAlert = ({ contact, user, request, respondUrl, mapUrl }) => {
  const label = `${request.category.replace('_', ' ')} (${request.severity} severity)`;
  const lines = [
    `${user.full_name} created an emergency request on Helpmate and listed you as an emergency contact.`,
    `Type: ${label}`,
    request.description ? `Details: ${request.description}` : null,
    mapUrl ? `Shared location: ${mapUrl}` : 'Location was not shared.',
    `Please try to reach them directly${user.phone ? ` on ${user.phone}` : ''}. If it is life-threatening, call your local emergency number.`,
    `Let them know whether you can help: ${respondUrl}`,
  ].filter(Boolean);
  return send({
    to: contact.email, subject: `Emergency alert: ${user.full_name} may need help`,
    text: lines.join('\n\n'),
    html: layout('Emergency alert', `<p><strong>${h(user.full_name)}</strong> created an emergency request and listed you as an emergency contact.</p>
    <p><strong>Type:</strong> ${h(label)}</p>${request.description ? `<p><strong>Details:</strong> ${h(request.description)}</p>` : ''}
    ${mapUrl ? `<p><a href="${h(mapUrl)}">View shared location</a></p>` : '<p>Location was not shared.</p>'}
    <p>Please try to reach them directly${user.phone ? ` on <strong>${h(user.phone)}</strong>` : ''}. If it is life-threatening, call your local emergency number.</p>
    <p><a href="${h(respondUrl)}" style="display:inline-block;background:#b91c1c;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Tell them if you can help</a></p>`),
  });
};
