const WRITING_FIELDS = 'textarea, input:not([type]), input[type="text" i], input[type="search" i], [contenteditable]:not([contenteditable="false" i])';

const unassistedWriting = {
  spellCheck: false,
  autoCorrect: 'off',
  autoCapitalize: 'off',
  writingsuggestions: 'false',
  'data-gramm': 'false',
  'data-gramm_editor': 'false',
  'data-enable-grammarly': 'false',
};

export const PRACTICE_INPUT_PROPS = { ...unassistedWriting, autoComplete: 'off' };

const fieldAttributes = Object.entries(unassistedWriting).map(([name, value]) => [name.toLowerCase(), String(value)]);

function configureField(field) {
  for (const [name, value] of fieldAttributes) {
    // Keep casing rules on fields such as voucher and exam codes.
    if (name === 'autocapitalize' && field.hasAttribute(name)) continue;
    if (field.getAttribute(name) !== value) field.setAttribute(name, value);
  }
}

function configureFieldsIn(element) {
  if (element.matches(WRITING_FIELDS)) configureField(element);
  element.querySelectorAll(WRITING_FIELDS).forEach(configureField);
}

export function disableWritingAssistance(targetDocument) {
  const root = targetDocument.documentElement;
  root.setAttribute('spellcheck', 'false');
  root.setAttribute('writingsuggestions', 'false');
  configureFieldsIn(root);

  const observer = new MutationObserver((records) => {
    for (const { type, target, addedNodes } of records) {
      if (type === 'attributes' && target.matches(WRITING_FIELDS)) configureField(target);
      for (const node of addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) configureFieldsIn(node);
      }
    }
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'contenteditable'] });
  return () => observer.disconnect();
}
