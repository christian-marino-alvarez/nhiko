import {
  DEFAULT_INTENTION as ACCESS_INTENTION,
  DEFAULT_PURPOSE as ACCESS_PURPOSE,
  __ID__ as ACCESS_ID,
} from '@nhiko/uca-access/constants';
import { SignalType as AccessSignalType } from '@nhiko/uca-access/types';
import {
  DEFAULT_INTENTION as ACTION_INTENTION,
  DEFAULT_PURPOSE as ACTION_PURPOSE,
  __ID__ as ACTION_ID,
} from '@nhiko/uca-action/constants';
import { SignalType as ActionSignalType } from '@nhiko/uca-action/types';
import {
  DEFAULT_INTENTION as BOX_INTENTION,
  DEFAULT_PURPOSE as BOX_PURPOSE,
  __ID__ as BOX_ID,
} from '@nhiko/uca-box/constants';
import { SignalType as BoxSignalType } from '@nhiko/uca-box/types';
import {
  DEFAULT_INTENTION as CARD_INTENTION,
  DEFAULT_PURPOSE as CARD_PURPOSE,
  __ID__ as CARD_ID,
} from '@nhiko/uca-card/constants';
import { SignalType as CardSignalType } from '@nhiko/uca-card/types';
import {
  DEFAULT_INTENTION as CHIP_INTENTION,
  DEFAULT_PURPOSE as CHIP_PURPOSE,
  __ID__ as CHIP_ID,
} from '@nhiko/uca-chip/constants';
import { SignalType as ChipSignalType } from '@nhiko/uca-chip/types';
import {
  DEFAULT_INTENTION as CHOICE_INTENTION,
  DEFAULT_PURPOSE as CHOICE_PURPOSE,
  __ID__ as CHOICE_ID,
} from '@nhiko/uca-choice/constants';
import { SignalType as ChoiceSignalType } from '@nhiko/uca-choice/types';
import {
  DEFAULT_INTENTION as DIALOG_INTENTION,
  DEFAULT_PURPOSE as DIALOG_PURPOSE,
  __ID__ as DIALOG_ID,
} from '@nhiko/uca-dialog/constants';
import { SignalType as DialogSignalType } from '@nhiko/uca-dialog/types';
import {
  DEFAULT_INTENTION as HEADING_INTENTION,
  DEFAULT_PURPOSE as HEADING_PURPOSE,
  __ID__ as HEADING_ID,
} from '@nhiko/uca-heading/constants';
import { SignalType as HeadingSignalType } from '@nhiko/uca-heading/types';
import {
  DEFAULT_INTENTION as INPUT_INTENTION,
  DEFAULT_PURPOSE as INPUT_PURPOSE,
  __ID__ as INPUT_ID,
} from '@nhiko/uca-input/constants';
import { SignalType as InputSignalType } from '@nhiko/uca-input/types';
import {
  DEFAULT_INTENTION as LIST_INTENTION,
  DEFAULT_PURPOSE as LIST_PURPOSE,
  __ID__ as LIST_ID,
} from '@nhiko/uca-list/constants';
import { SignalType as ListSignalType } from '@nhiko/uca-list/types';
import {
  DEFAULT_INTENTION as MOMENT_INTENTION,
  DEFAULT_PURPOSE as MOMENT_PURPOSE,
  __ID__ as MOMENT_ID,
} from '@nhiko/uca-moment/constants';
import { SignalType as MomentSignalType } from '@nhiko/uca-moment/types';
import {
  DEFAULT_INTENTION as PARAGRAPH_INTENTION,
  DEFAULT_PURPOSE as PARAGRAPH_PURPOSE,
  __ID__ as PARAGRAPH_ID,
} from '@nhiko/uca-paragraph/constants';
import { SignalType as ParagraphSignalType } from '@nhiko/uca-paragraph/types';
import {
  DEFAULT_INTENTION as PICTURE_INTENTION,
  DEFAULT_PURPOSE as PICTURE_PURPOSE,
  __ID__ as PICTURE_ID,
} from '@nhiko/uca-picture/constants';
import { SignalType as PictureSignalType } from '@nhiko/uca-picture/types';
import {
  DEFAULT_INTENTION as PROGRESS_INTENTION,
  DEFAULT_PURPOSE as PROGRESS_PURPOSE,
  __ID__ as PROGRESS_ID,
} from '@nhiko/uca-progress/constants';
import { SignalType as ProgressSignalType } from '@nhiko/uca-progress/types';
import {
  DEFAULT_INTENTION as QUANTITY_INTENTION,
  DEFAULT_PURPOSE as QUANTITY_PURPOSE,
  __ID__ as QUANTITY_ID,
} from '@nhiko/uca-quantity/constants';
import { SignalType as QuantitySignalType } from '@nhiko/uca-quantity/types';
import {
  DEFAULT_INTENTION as RANGE_INTENTION,
  DEFAULT_PURPOSE as RANGE_PURPOSE,
  __ID__ as RANGE_ID,
} from '@nhiko/uca-range/constants';
import { SignalType as RangeSignalType } from '@nhiko/uca-range/types';
import {
  DEFAULT_INTENTION as SEPARATOR_INTENTION,
  DEFAULT_PURPOSE as SEPARATOR_PURPOSE,
  __ID__ as SEPARATOR_ID,
} from '@nhiko/uca-separator/constants';
import { SignalType as SeparatorSignalType } from '@nhiko/uca-separator/types';
import {
  DEFAULT_INTENTION as SLIDER_INTENTION,
  DEFAULT_PURPOSE as SLIDER_PURPOSE,
  __ID__ as SLIDER_ID,
} from '@nhiko/uca-slider/constants';
import { SignalType as SliderSignalType } from '@nhiko/uca-slider/types';
import {
  DEFAULT_INTENTION as STATUS_INTENTION,
  DEFAULT_PURPOSE as STATUS_PURPOSE,
  __ID__ as STATUS_ID,
} from '@nhiko/uca-status/constants';
import { SignalType as StatusSignalType } from '@nhiko/uca-status/types';
import {
  DEFAULT_INTENTION as SYMBOL_INTENTION,
  DEFAULT_PURPOSE as SYMBOL_PURPOSE,
  __ID__ as SYMBOL_ID,
} from '@nhiko/uca-symbol/constants';
import { SignalType as SymbolSignalType } from '@nhiko/uca-symbol/types';
import {
  DEFAULT_INTENTION as TOAST_INTENTION,
  DEFAULT_PURPOSE as TOAST_PURPOSE,
  __ID__ as TOAST_ID,
} from '@nhiko/uca-toast/constants';
import { SignalType as ToastSignalType } from '@nhiko/uca-toast/types';
import {
  DEFAULT_INTENTION as TOGGLE_INTENTION,
  DEFAULT_PURPOSE as TOGGLE_PURPOSE,
  __ID__ as TOGGLE_ID,
} from '@nhiko/uca-toggle/constants';
import { SignalType as ToggleSignalType } from '@nhiko/uca-toggle/types';
import type {
  ComponentType,
  ViewComponent,
  WebUcaSummary,
} from './types.mts';

export const __ID__ = 'view';

export const COMPONENT_SEPARATOR = '@';

export const ROOT_ELEMENT_ID = 'onboarding-root';

export const PROMPT_CAPABILITY_ID = 'prompt';

export const MATERIAL_CAPABILITY_ID = 'material';

export const STREAM_TRANSFORMER_CAPABILITY_ID = 'stream-transformer';

export const BROWSER_CAPABILITY_ID = 'browser';

export const MEMORY_CAPABILITY_ID = 'memory';

export const TELEMETRY_CAPABILITY_ID = 'telemetry';

export const NHIKO_LOGO_SVG = `<svg width="96" height="96" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5"/><rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10"/><path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

export const DEFAULT_PURPOSE =
  'Construir y renderizar progresivamente la interfaz demandada por cualquier UCA de dominio empleando la Prompt API en streaming, Material Design 3 y las 22 UCAs Web del catálogo';

export const AIM =
  'Interpretar la disposición y especificación recibida desde la UCA demandante, mostrar el skeleton a pantalla completa mientras la Prompt API realiza la inferencia inicial, consultar el modelo espacial de Material Design 3, inferir en streaming la composición jerárquica de componentes en preorden padre-hijo e hidratar cada elemento usando las 22 UCAs Web del catálogo';

export const DEFAULT_LIMITS: readonly string[] = [
  'Emitir en primer lugar el contenedor raíz de la vista (id: "onboarding-root", parentId: "body", component: "box") seguido de sus componentes hijos de modo que todo contenedor padre (box o card) preceda a sus hijos',
  'Respetar el propósito, la intención y los límites de la UCA demandante aplicando cualidades Material Design 3 sin desbordamiento',
  'Cuando se incluya un componente picture para el logotipo de Nhiko, omitir src (se resuelve automáticamente) y asignar en alt "Logotipo de Nhiko"',
  'Asignar content visible y conciso en español a los componentes textuales (heading, paragraph, action, status, chip) y valores numéricos válidos a progress (value entre 0 y 100, total: 100)',
] as const;

export const RENDER_SIGNALS: Readonly<Record<ComponentType, string>> = {
  access: AccessSignalType.RENDER,
  action: ActionSignalType.RENDER,
  box: BoxSignalType.RENDER,
  card: CardSignalType.RENDER,
  chip: ChipSignalType.RENDER,
  choice: ChoiceSignalType.RENDER,
  dialog: DialogSignalType.RENDER,
  heading: HeadingSignalType.RENDER,
  input: InputSignalType.RENDER,
  list: ListSignalType.RENDER,
  moment: MomentSignalType.RENDER,
  paragraph: ParagraphSignalType.RENDER,
  picture: PictureSignalType.RENDER,
  progress: ProgressSignalType.RENDER,
  quantity: QuantitySignalType.RENDER,
  range: RangeSignalType.RENDER,
  separator: SeparatorSignalType.RENDER,
  slider: SliderSignalType.RENDER,
  status: StatusSignalType.RENDER,
  symbol: SymbolSignalType.RENDER,
  toast: ToastSignalType.RENDER,
  toggle: ToggleSignalType.RENDER,
} as const;

export const UPDATE_SIGNALS: Readonly<Record<ComponentType, string>> = {
  access: AccessSignalType.UPDATE,
  action: ActionSignalType.UPDATE,
  box: BoxSignalType.UPDATE,
  card: CardSignalType.UPDATE,
  chip: ChipSignalType.UPDATE,
  choice: ChoiceSignalType.UPDATE,
  dialog: DialogSignalType.UPDATE,
  heading: HeadingSignalType.UPDATE,
  input: InputSignalType.UPDATE,
  list: ListSignalType.UPDATE,
  moment: MomentSignalType.UPDATE,
  paragraph: ParagraphSignalType.UPDATE,
  picture: PictureSignalType.UPDATE,
  progress: ProgressSignalType.UPDATE,
  quantity: QuantitySignalType.UPDATE,
  range: RangeSignalType.UPDATE,
  separator: SeparatorSignalType.UPDATE,
  slider: SliderSignalType.UPDATE,
  status: StatusSignalType.UPDATE,
  symbol: SymbolSignalType.UPDATE,
  toast: ToastSignalType.UPDATE,
  toggle: ToggleSignalType.UPDATE,
} as const;

export const CREATED_SIGNALS: readonly string[] = [
  AccessSignalType.CREATED,
  ActionSignalType.CREATED,
  BoxSignalType.CREATED,
  CardSignalType.CREATED,
  ChipSignalType.CREATED,
  ChoiceSignalType.CREATED,
  DialogSignalType.CREATED,
  HeadingSignalType.CREATED,
  InputSignalType.CREATED,
  ListSignalType.CREATED,
  MomentSignalType.CREATED,
  ParagraphSignalType.CREATED,
  PictureSignalType.CREATED,
  ProgressSignalType.CREATED,
  QuantitySignalType.CREATED,
  RangeSignalType.CREATED,
  SeparatorSignalType.CREATED,
  SliderSignalType.CREATED,
  StatusSignalType.CREATED,
  SymbolSignalType.CREATED,
  ToastSignalType.CREATED,
  ToggleSignalType.CREATED,
] as const;

export const UPDATED_SIGNALS: readonly string[] = [
  AccessSignalType.UPDATED,
  ActionSignalType.UPDATED,
  BoxSignalType.UPDATED,
  CardSignalType.UPDATED,
  ChipSignalType.UPDATED,
  ChoiceSignalType.UPDATED,
  DialogSignalType.UPDATED,
  HeadingSignalType.UPDATED,
  InputSignalType.UPDATED,
  ListSignalType.UPDATED,
  MomentSignalType.UPDATED,
  ParagraphSignalType.UPDATED,
  PictureSignalType.UPDATED,
  ProgressSignalType.UPDATED,
  QuantitySignalType.UPDATED,
  RangeSignalType.UPDATED,
  SeparatorSignalType.UPDATED,
  SliderSignalType.UPDATED,
  StatusSignalType.UPDATED,
  SymbolSignalType.UPDATED,
  ToastSignalType.UPDATED,
  ToggleSignalType.UPDATED,
] as const;

export const EVENT_SIGNALS: readonly string[] = [
  AccessSignalType.EVENT,
  ActionSignalType.EVENT,
  BoxSignalType.EVENT,
  CardSignalType.EVENT,
  ChipSignalType.EVENT,
  ChoiceSignalType.EVENT,
  DialogSignalType.EVENT,
  HeadingSignalType.EVENT,
  InputSignalType.EVENT,
  ListSignalType.EVENT,
  MomentSignalType.EVENT,
  ParagraphSignalType.EVENT,
  PictureSignalType.EVENT,
  ProgressSignalType.EVENT,
  QuantitySignalType.EVENT,
  RangeSignalType.EVENT,
  SeparatorSignalType.EVENT,
  SliderSignalType.EVENT,
  StatusSignalType.EVENT,
  SymbolSignalType.EVENT,
  ToastSignalType.EVENT,
  ToggleSignalType.EVENT,
] as const;

export const WEB_UCAS: readonly WebUcaSummary[] = [
  { component: BOX_ID, purpose: BOX_PURPOSE, intention: BOX_INTENTION },
  { component: CARD_ID, purpose: CARD_PURPOSE, intention: CARD_INTENTION },
  { component: LIST_ID, purpose: LIST_PURPOSE, intention: LIST_INTENTION },
  { component: HEADING_ID, purpose: HEADING_PURPOSE, intention: HEADING_INTENTION },
  { component: PARAGRAPH_ID, purpose: PARAGRAPH_PURPOSE, intention: PARAGRAPH_INTENTION },
  { component: SEPARATOR_ID, purpose: SEPARATOR_PURPOSE, intention: SEPARATOR_INTENTION },
  { component: SYMBOL_ID, purpose: SYMBOL_PURPOSE, intention: SYMBOL_INTENTION },
  { component: STATUS_ID, purpose: STATUS_PURPOSE, intention: STATUS_INTENTION },
  { component: PROGRESS_ID, purpose: PROGRESS_PURPOSE, intention: PROGRESS_INTENTION },
  { component: PICTURE_ID, purpose: PICTURE_PURPOSE, intention: PICTURE_INTENTION },
  { component: CHIP_ID, purpose: CHIP_PURPOSE, intention: CHIP_INTENTION },
  { component: ACTION_ID, purpose: ACTION_PURPOSE, intention: ACTION_INTENTION },
  { component: ACCESS_ID, purpose: ACCESS_PURPOSE, intention: ACCESS_INTENTION },
  { component: INPUT_ID, purpose: INPUT_PURPOSE, intention: INPUT_INTENTION },
  { component: TOGGLE_ID, purpose: TOGGLE_PURPOSE, intention: TOGGLE_INTENTION },
  { component: CHOICE_ID, purpose: CHOICE_PURPOSE, intention: CHOICE_INTENTION },
  { component: SLIDER_ID, purpose: SLIDER_PURPOSE, intention: SLIDER_INTENTION },
  { component: RANGE_ID, purpose: RANGE_PURPOSE, intention: RANGE_INTENTION },
  { component: QUANTITY_ID, purpose: QUANTITY_PURPOSE, intention: QUANTITY_INTENTION },
  { component: MOMENT_ID, purpose: MOMENT_PURPOSE, intention: MOMENT_INTENTION },
  { component: DIALOG_ID, purpose: DIALOG_PURPOSE, intention: DIALOG_INTENTION },
  { component: TOAST_ID, purpose: TOAST_PURPOSE, intention: TOAST_INTENTION },
] as const;

export const ROOT_SKELETON_COMPONENT: ViewComponent = {
  id: ROOT_ELEMENT_ID,
  parentId: 'body',
  component: 'box',
  purpose: 'Contenedor espacial raíz a pantalla completa con skeleton de carga de Nhiko',
  skeleton: true,
  qualities: {
    width: 'full',
    height: 'screen',
    direction: 'column',
    alignment: 'center',
    distribution: 'center',
    spacing: 'large',
    surface: 'default',
    textColor: 'light',
  },
};

export const LOADING_FALLBACK_COMPONENTS: readonly ViewComponent[] = [
  {
    id: ROOT_ELEMENT_ID,
    parentId: 'body',
    component: 'box',
    purpose: 'Contenedor espacial raíz a pantalla completa de la vista',
    skeleton: false,
    qualities: {
      width: 'full',
      height: 'screen',
      direction: 'column',
      alignment: 'center',
      distribution: 'center',
      spacing: 'large',
      surface: 'default',
      textColor: 'light',
    },
  },
  {
    id: 'onboarding-card',
    parentId: ROOT_ELEMENT_ID,
    component: 'card',
    purpose: 'Tarjeta tonal central de bienvenida y carga de Nhiko adaptada a la resolución del viewport',
    qualities: {
      width: 'half',
      maxWidth: 'wide',
      minWidth: 'regular',
      direction: 'column',
      alignment: 'center',
      gap: 'medium',
      spacing: 'xlarge',
      shape: 'extraLarge',
      outline: 'subtle',
      elevation: 'level2',
      surface: 'surfaceContainerHigh',
      textAlign: 'center',
    },
  },
  {
    id: 'onboarding-logo',
    parentId: 'onboarding-card',
    component: 'picture',
    purpose: 'Logotipo oficial de Nhiko en la cabecera de bienvenida',
    src: NHIKO_LOGO_DATA_URI,
    alt: 'Logotipo de Nhiko',
    qualities: {
      width: 'narrow',
      shape: 'medium',
    },
  },
  {
    id: 'onboarding-title',
    parentId: 'onboarding-card',
    component: 'heading',
    importance: 2,
    content: 'Preparando tu experiencia Nhiko',
  },
  {
    id: 'onboarding-message',
    parentId: 'onboarding-card',
    component: 'paragraph',
    content:
      'Estamos preparando a Nhiko para acompañarte en la búsqueda de tu próximo hogar. Todo funciona de forma exclusiva y en tu propio dispositivo, garantizando la total privacidad de tus preferencias, tus pisos guardados y tus consultas.',
    qualities: {
      textColor: 'muted',
      textSize: 'small',
    },
  },
  {
    id: 'onboarding-progress',
    parentId: 'onboarding-card',
    component: 'progress',
    label: 'Personalizando tu experiencia inmobiliaria',
    value: 0,
    total: 100,
    qualities: {
      width: 'full',
      shape: 'full',
    },
  },
] as const;

export const FALLBACK_COMPONENTS: readonly ViewComponent[] = [
  {
    id: ROOT_ELEMENT_ID,
    parentId: 'body',
    component: 'box',
    purpose: 'Contenedor espacial raíz a pantalla completa de la vista',
    skeleton: false,
    qualities: {
      width: 'full',
      height: 'screen',
      direction: 'column',
      alignment: 'center',
      distribution: 'center',
      spacing: 'large',
      surface: 'default',
      textColor: 'light',
    },
  },
  {
    id: 'onboarding-card',
    parentId: ROOT_ELEMENT_ID,
    component: 'card',
    purpose: 'Tarjeta tonal central de bienvenida de Nhiko adaptada a la resolución del viewport',
    qualities: {
      width: 'half',
      maxWidth: 'wide',
      minWidth: 'regular',
      direction: 'column',
      alignment: 'center',
      gap: 'medium',
      spacing: 'xlarge',
      shape: 'extraLarge',
      outline: 'subtle',
      elevation: 'level2',
      surface: 'surfaceContainerHigh',
      textAlign: 'center',
    },
  },
  {
    id: 'onboarding-logo',
    parentId: 'onboarding-card',
    component: 'picture',
    purpose: 'Logotipo oficial de Nhiko en la cabecera de bienvenida',
    src: NHIKO_LOGO_DATA_URI,
    alt: 'Logotipo de Nhiko',
    qualities: {
      width: 'narrow',
      shape: 'medium',
    },
  },
  {
    id: 'onboarding-title',
    parentId: 'onboarding-card',
    component: 'heading',
    importance: 2,
    content: 'Tu asesor inmobiliario está listo',
  },
  {
    id: 'onboarding-message',
    parentId: 'onboarding-card',
    component: 'paragraph',
    content:
      'Todo está preparado. Analiza, compara y elige tu próxima vivienda con la calma y el criterio de tu asesor inmobiliario personal y 100 % privado.',
    qualities: {
      textColor: 'muted',
      textSize: 'small',
    },
  },
  {
    id: 'onboarding-action',
    parentId: 'onboarding-card',
    component: 'action',
    action: 'start',
    icon: 'rocket_launch',
    content: 'Comenzar',
    qualities: {
      variant: 'filled',
      shape: 'full',
      width: 'full',
      direction: 'row',
      alignment: 'center',
      distribution: 'center',
      gap: 'small',
    },
  },
] as const;
