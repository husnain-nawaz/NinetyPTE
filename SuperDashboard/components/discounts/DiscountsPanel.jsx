import { Tags } from 'lucide-react';
import CommerceRecordsPanel from '../commerce/CommerceRecordsPanel';
import { formatRecordDate, recordNumber } from '../commerce/recordDisplay';
import { changeDiscountTrash, fetchDiscountCodes, saveDiscountCode } from './discountApi';
import DiscountEditor from './DiscountEditor';

const definition = {
  id: 'discounts',
  title: 'Discounts',
  description: 'Promotional coupon codes',
  Icon: Tags,
  itemName: 'discount code',
  addLabel: 'Create Discount',
  editLabel: (row) => `Edit discount code ${row.code}`,
  savedMessage: 'Discount code saved.',
  empty: 'No discount codes yet.',
  read: fetchDiscountCodes,
  save: saveDiscountCode,
  changeTrash: changeDiscountTrash,
  recordLabel: (row) => row.code,
  trashMessage: 'The discount will stop working and move to the Recycle Bin. Linked promotions will keep their discount selection.',
  restoreMessage: 'This discount will return to the list paused. Enable it when it is ready to use.',
  purgeMessage: 'This permanently deletes the discount code. Any promotions linked to the code will lose access to it.',
  columns: [
    ['Code', (row) => <code className="font-bold">{row.code}</code>],
    ['Discount', (row) => `${recordNumber.format(row.discount_value)}${row.discount_type === 'percent' ? '%' : ' fixed'}`],
    ['Uses', (row) => row.max_uses == null ? `${row.used_count} / unlimited` : `${row.used_count} / ${row.max_uses}`],
    ['Expires', (row) => formatRecordDate(row.expires_at)],
    ['Status', (row) => Number(row.is_active) === 1 ? 'Enabled' : 'Paused'],
  ],
};

export default function DiscountsPanel({ canManage, canRecycle }) {
  return <CommerceRecordsPanel definition={definition} Editor={DiscountEditor} canManage={canManage} canRecycle={canRecycle} />;
}
