import { ColorPickerFieldInput, MediaPickerFieldInput } from './PuckCustomFieldControls';

/**
 * Creates a Puck custom field combining manual URL input with direct File Manager media selection.
 */
export function createMediaPickerField({
  label = 'Image URL',
  purpose = 'image',
  placeholder = '/api/media/file/... or https://...',
} = {}) {
  return {
    type: 'custom',
    label,
    render: ({ name, value, onChange, readOnly }) => (
      <MediaPickerFieldInput
        name={name}
        label={label}
        purpose={purpose}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        readOnly={readOnly}
      />
    ),
  };
}

/**
 * Creates a Puck custom color swatch + native hex picker field.
 */
export function createColorPickerField({ label = 'Color' } = {}) {
  return {
    type: 'custom',
    label,
    render: ({ name, value, onChange, readOnly }) => (
      <ColorPickerFieldInput
        name={name}
        label={label}
        value={value}
        onChange={onChange}
        readOnly={readOnly}
      />
    ),
  };
}
