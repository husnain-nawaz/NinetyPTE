import { Tags } from 'lucide-react';
import CommerceRecordsPanel from '../commerce/CommerceRecordsPanel';
import { formatRecordDate, recordNumber } from '../commerce/recordDisplay';
import { fetchDiscountCodes, saveDiscountCode } from './discountApi';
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
  columns: [
    ['Code', (row) => <code className="font-bold">{row.code}</code>],
    ['Discount', (row) => `${recordNumber.format(row.discount_value)}${row.discount_type === 'percent' ? '%' : ' fixed'}`],
    ['Uses', (row) => row.max_uses == null ? `${row.used_count} / unlimited` : `${row.used_count} / ${row.max_uses}`],
    ['Expires', (row) => formatRecordDate(row.expires_at)],
    ['Status', (row) => Number(row.is_active) === 1 ? 'Enabled' : 'Paused'],
  ],
};

export default function DiscountsPanel() {
  return <CommerceRecordsPanel definition={definition} Editor={DiscountEditor} />;
}
