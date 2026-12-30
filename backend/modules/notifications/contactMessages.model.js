import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { CONTACT_STATUSES } from '../../shared/contactMessages.js';

let schemaInFlight;
export function ensureContactTables() {
  schemaInFlight ??= ensureTables('notify', ['contact_messages', 'contact_message_events'])
    .finally(() => { schemaInFlight = undefined; });
  return schemaInFlight;
}

function withContacts(run) {
  return readWithSchemaRecovery(async () => run(await getDataSource('notify')), ensureContactTables);
}

function messageView(row) {
  return {
    id: row.id, name: row.name, email: row.email, category: row.category, subject: row.subject,
    status: row.status, createdAt: row.created_at, trashedAt: row.trashed_at,
  };
}

export function createContactMessage(payload, submissionKey) {
  return withContacts(async (source) => {
    const contacts = source.getRepository('contact_messages');
    try {
      const result = await contacts.createQueryBuilder().insert()
        .values({ ...payload, submission_key: submissionKey }).updateEntity(false).execute();
      return { messageId: result.raw.insertId };
    } catch (error) {
      if (!submissionKey || (error.driverError?.code ?? error.code) !== 'ER_DUP_ENTRY') throw error;
      const saved = await contacts.findOne({ select: { id: true }, where: { submission_key: submissionKey } });
      if (!saved) throw error;
      return { messageId: saved.id };
    }
  });
}

export function listContactMessages({ box, status, category, search, oldest, page, pageSize }) {
  return withContacts(async (source) => {
    const contacts = source.getRepository('contact_messages');
    const query = contacts.createQueryBuilder('contact')
      .where(box === 'trash' ? 'contact.trashed_at IS NOT NULL' : 'contact.trashed_at IS NULL');
    if (status) query.andWhere('contact.status = :status', { status });
    if (category === 'uncategorized') query.andWhere('contact.category IS NULL');
    else if (category) query.andWhere('contact.category = :category', { category });
    if (search) {
      const reference = /^(?:CU-)?(\d{1,10})$/i.exec(search);
      query.andWhere(`(contact.name LIKE :term ESCAPE '!' OR contact.email LIKE :term ESCAPE '!'
        OR contact.phone LIKE :term ESCAPE '!' OR contact.subject LIKE :term ESCAPE '!'
        OR contact.message LIKE :term ESCAPE '!' ${reference ? 'OR contact.id = :reference' : ''})`,
      { term: `%${search.replace(/[!%_]/g, '!$&')}%`, ...(reference && { reference: Number(reference[1]) }) });
    }

    const [total, groups] = await Promise.all([
      query.getCount(),
      contacts.createQueryBuilder('contact')
        .select('contact.status', 'status').addSelect('contact.trashed_at IS NOT NULL', 'inTrash')
        .addSelect('COUNT(*)', 'total')
        .groupBy('contact.status').addGroupBy('contact.trashed_at IS NOT NULL').getRawMany(),
    ]);
    const counts = { inbox: 0, trash: 0, ...Object.fromEntries(Object.keys(CONTACT_STATUSES).map((key) => [key, 0])) };
    for (const group of groups) {
      const size = Number(group.total);
      if (Number(group.inTrash)) counts.trash += size;
      else {
        counts.inbox += size;
        counts[group.status] = size;
      }
    }

    const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
    const order = oldest ? 'ASC' : 'DESC';
    if (box === 'trash') query.orderBy('contact.trashed_at', order).addOrderBy('contact.id', order);
    else query.orderBy('contact.id', order);
    const rows = total ? await query
      .select(['id', 'name', 'email', 'subject', 'category', 'status', 'created_at', 'trashed_at'].map((column) => `contact.${column} AS ${column}`))
      .addSelect('LEFT(contact.message, 240)', 'preview')
      .offset((currentPage - 1) * pageSize).limit(pageSize).getRawMany() : [];
    return { items: rows.map((row) => ({ ...messageView(row), preview: row.preview })), page: currentPage, pageSize, total, counts };
  });
}

async function messageDetail(manager, row) {
  const events = await manager.getRepository('contact_message_events').find({
    where: { message_id: row.id }, order: { id: 'DESC' }, take: 50,
  });
  return {
    ...messageView(row), phone: row.phone, message: row.message, note: row.staff_note ?? '', revision: row.revision,
    events: events.map((event) => ({
      id: event.id, action: event.action, actor: event.actor_name, createdAt: event.created_at,
      from: event.from_status, to: event.to_status,
    })),
  };
}

export function getContactMessage(id) {
  return withContacts((source) => source.transaction(async (manager) => {
    const row = await manager.getRepository('contact_messages').findOneBy({ id });
    return row ? messageDetail(manager, row) : null;
  }));
}

export function changeContactMessage(id, { action, revision, status, note, actor }) {
  return withContacts((source) => source.transaction(async (manager) => {
    const contacts = manager.getRepository('contact_messages');
    const row = await contacts.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row) return { missing: true };

    const needsTrash = action === 'restore' || action === 'purge';
    if (row.revision !== revision || Boolean(row.trashed_at) !== needsTrash) return { conflict: true };
    if (action === 'purge') {
      await contacts.delete({ id });
      return { removed: true };
    }

    const events = [];
    const changes = { revision: row.revision + 1 };
    if (action === 'update') {
      if (status !== row.status) {
        changes.status = status;
        events.push({ action: 'status', from_status: row.status, to_status: status });
      }
      if (note !== (row.staff_note ?? '')) {
        changes.staff_note = note || null;
        events.push({ action: note ? 'note' : 'clear_note' });
      }
    } else {
      changes.trashed_at = needsTrash ? null : new Date();
      events.push({ action });
    }
    if (events.length) {
      await contacts.update({ id }, changes);
      await manager.getRepository('contact_message_events').insert(events.map((event) => ({
        ...event, message_id: id, actor_name: actor,
      })));
      Object.assign(row, changes);
    }
    return { record: await messageDetail(manager, row) };
  }));
}
