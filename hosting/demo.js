// Temporary accounts never read or mutate legacy demo rows or registered identities.
async function demoRequest({ sql, box, path, post, b, token, now }) {
  const uid = box.uid
  const { students, swaps } = JSON.parse(box.state)
  const me = students[uid - 1]
  if (post) check(b.actor === uid, 'Account changed. Refresh before continuing.', 403)
  if (post && path === '/api/profile') {
    const next = validateProfile(b, uid)
    if (b.photo !== undefined) me.photo = b.photo === null ? null : picture(b.photo)
    Object.assign(me, next)
  } else if (post && path === '/api/swaps') {
    const { recipient } = b
    check(Number.isSafeInteger(recipient) && recipient !== uid)
    const other = students[recipient - 1]
    check(other && !other.hidden, 'Student unavailable.', 403)
    const data = terms(b)
    const { teach, learn } = data
    check(
      me.offer.includes(teach) &&
        other.want.includes(teach) &&
        me.want.includes(learn) &&
        other.offer.includes(learn),
      'Skills changed.',
    )
    check(
      !swaps.some(
        (s) =>
          [s.sender, s.recipient].includes(uid) &&
          [s.sender, s.recipient].includes(recipient) &&
          ['Pending', 'Accepted'].includes(s.status),
      ),
      'You already have an active exchange.',
      409,
    )
    swaps.unshift({
      ...data,
      id: swaps.length + 1,
      sender: uid,
      recipient,
      status: 'Pending',
      firstConfirmation: null,
      created: now,
      updated: now,
    })
  } else if (post && /^\/api\/swaps\/\d+$/.test(path)) {
    const row = swaps.find((s) => s.id === Number(path.split('/').pop()))
    check(row && [row.sender, row.recipient].includes(uid), 'Exchange unavailable.', 403)
    if (b.action === 'confirm') {
      check(
        row.status === 'Accepted' && row.firstConfirmation !== uid,
        'This exchange cannot be confirmed again.',
        409,
      )
      if (row.firstConfirmation) row.status = 'Completed'
      else row.firstConfirmation = uid
    } else {
      check(row.recipient === uid, 'Only the recipient can respond.', 403)
      check(
        row.status === 'Pending' && ['accept', 'reject'].includes(b.action),
        'Request already resolved.',
        409,
      )
      row.status = b.action === 'accept' ? 'Accepted' : 'Rejected'
    }
    row.updated = now
  } else check(!post && ['/api/state', '/api/session'].includes(path), 'Unknown request.', 404)
  if (post) {
    const state = JSON.stringify({ students, swaps })
    check(enc.encode(state).length < 1500000, 'Demo space full. Sign out to start another.', 413)
    const r = await sql(
      'UPDATE v2_demo SET state=?, version=version+1 WHERE token=? AND version=? AND expires>?',
      state,
      token,
      box.version,
      now,
    ).run()
    check(r.meta.changes, 'Demo changed. Refresh before continuing.', 409)
  }
  const mine = swaps
    .filter((s) => s.sender === uid || s.recipient === uid)
    .sort((a, b) => b.updated - a.updated || b.id - a.id)
  const visible = students.filter(
    (p) => p.id === uid || !p.hidden || mine.some((s) => [s.sender, s.recipient].includes(p.id)),
  )
  return json({
    uid,
    swaps: mine,
    students: visible.map((p) => ({
      ...p,
      photo: p.photo ? 'data:' + pictureType(p.photo) + ';base64,' + p.photo : null,
    })),
  })
}
