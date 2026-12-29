import { Ticket } from 'lucide-react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import CommerceRecordsPanel from '../commerce/CommerceRecordsPanel';
import { formatRecordDate, recordNumber } from '../commerce/recordDisplay';
import { changeVoucherTrash, fetchExamVoucherOrders, saveExamVoucherOrder } from './voucherApi';
import VoucherEditor from './VoucherEditor';

const definition = {
  id: 'vouchers',
  title: 'Vouchers',
  description: 'PTE exam voucher orders',
  Icon: Ticket,
  itemName: 'voucher order',
  addLabel: 'Add Voucher',
  editLabel: (row) => `Edit voucher order ${row.id}`,
  canEdit: (row) => ['pending', 'issued'].includes(row.status),
  savedMessage: 'Voucher order saved.',
  empty: 'No exam voucher orders yet.',
  read: fetchExamVoucherOrders,
  save: saveExamVoucherOrder,
  changeTrash: changeVoucherTrash,
  recordLabel: (row) => `Voucher order #${row.id}`,
  trashMessage: 'This voucher order will move to the Recycle Bin. Its code and issue status will be kept.',
  restoreMessage: 'This order will return with its original code and issue status.',
  purgeMessage: 'This permanently deletes the voucher order and its saved code.',
  columns: [
    ['Order', (row) => `#${row.id}`],
    ['Exam', (row) => row.exam_type],
    ['Country', (row) => row.country_code],
    ['Account number', (row) => formatAccountNumber(row.accountNumber) || '—'],
    ['Savings', (row) => `PKR ${recordNumber.format(row.discount_pkr)}`],
    ['Status', (row) => <span className="capitalize">{row.status}</span>],
    ['Ordered', (row) => formatRecordDate(row.created_at)],
  ],
};

export default function VouchersPanel({ canManage, canRecycle }) {
  return <CommerceRecordsPanel definition={definition} Editor={VoucherEditor} canManage={canManage} canRecycle={canRecycle} />;
}
