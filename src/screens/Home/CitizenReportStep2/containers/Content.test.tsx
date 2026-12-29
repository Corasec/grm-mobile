import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  MediaTypeOptions: {},
}));
jest.mock('react-native-modal-datetime-picker', () => () => null);
jest.mock('../../../../components/CustomDropDownPicker/CustomDropDownPicker', () => () => null);
jest.mock('../../GRM/components/AddAttachmentCard', () => () => null);
jest.mock('../../../../translations/i18n', () => ({ i18n: { t: (key: string) => key, locale: 'fr' } }));

import { Provider } from 'react-native-paper';
import Content from './Content';

const types = [
  { id: 1, name: 'Demande d’information' },
  { id: 2, name: 'Plainte' },
];
const subTypes = [
  { id: 10, name: 'Information', parent: { id: 1 } },
  { id: 20, name: 'Foncier', parent: { id: 2 } },
  { id: 21, name: 'Environnement', parent: { id: 2 } },
];
const categories = [
  { id: 100, name: 'Information générale', parent_id: '10' },
  { id: 200, name: 'Limite de parcelle', parent_id: '20' },
  { id: 201, name: 'Indemnisation', parent_id: '20' },
];
const components = [{ id: 5, name: 'Composante 1' }];
const subComponents = [{ id: 50, name: 'Sous-composante 1.1', parent: { id: 5 } }];

function pickers(tree: any) {
  const mocked = require('../../../../components/CustomDropDownPicker/CustomDropDownPicker');
  return tree.root.findAll((node: any) => node.type === mocked);
}

async function render() {
  let tree: any;
  await act(async () => {
    tree = renderer.create(
      <Provider>
      <Content
        stepOneParams={{}}
        issueTypes={types}
        issueSubTypes={subTypes}
        issueCategories={categories}
        issueComponents={components}
        issueSubComponents={subComponents}
      />
      </Provider>
    );
  });
  return tree;
}

it('chooses by itself the subtype and the category alone under the type, down to the first real choice', async () => {
  const tree = await render();
  await act(async () => pickers(tree)[0].props.onSelectItem(types[0]));
  expect(pickers(tree)[1].props.value).toBe('Information');
  expect(pickers(tree)[2].props.value).toBe('Information générale');

  // Two subtypes: nothing chosen, nor the category
  await act(async () => pickers(tree)[0].props.onSelectItem(types[1]));
  expect(pickers(tree)[1].props.value).toBeNull();
  expect(pickers(tree)[2].props.value).toBeNull();
});

it('chooses by itself a subcomponent alone under the component', async () => {
  const tree = await render();
  await act(async () => pickers(tree)[3].props.onSelectItem(components[0]));
  expect(pickers(tree)[4].props.value).toBe('Sous-composante 1.1');
});
