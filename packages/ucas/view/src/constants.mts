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
  DEFAULT_INTENTION as HEADING_INTENTION,
  DEFAULT_PURPOSE as HEADING_PURPOSE,
  __ID__ as HEADING_ID,
} from '@nhiko/uca-heading/constants';
import { SignalType as HeadingSignalType } from '@nhiko/uca-heading/types';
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
  DEFAULT_INTENTION as SYMBOL_INTENTION,
  DEFAULT_PURPOSE as SYMBOL_PURPOSE,
  __ID__ as SYMBOL_ID,
} from '@nhiko/uca-symbol/constants';
import { SignalType as SymbolSignalType } from '@nhiko/uca-symbol/types';
import type {
  ComponentType,
  ViewComponent,
  WebUcaSummary,
} from './types.mts';

export const __ID__ = 'view';

export const COMPONENT_SEPARATOR = '@';

export const ROOT_ELEMENT_ID = 'onboarding-root';

export const TELEMETRY_CAPABILITY_ID = 'telemetry';

export const NHIKO_LOGO_SVG = `<svg width="96" height="96" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5"/><rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10"/><path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

export const DEFAULT_PURPOSE =
  'Construir y renderizar progresivamente la interfaz demandada por cualquier UCA de dominio empleando Material Design 3 y las 8 UCAs Web activas del catálogo';

export const AIM =
  'Interpretar la disposición y composición recibida desde la UCA demandante e hidratar en preorden padre-hijo cada elemento usando las 8 UCAs Web activas del catálogo';

export const DEFAULT_LIMITS: readonly string[] = [
  'Emitir en primer lugar el contenedor raíz de la vista (id: "onboarding-root", parentId: "body", component: "box") seguido de sus componentes hijos de modo que todo contenedor padre (box o card) preceda a sus hijos',
  'Respetar el propósito, la intención y los límites de la UCA demandante aplicando cualidades Material Design 3 sin desbordamiento',
  'Cuando se incluya un componente picture para el logotipo de Nhiko, omitir src (se resuelve automáticamente) y asignar en alt "Logotipo de Nhiko"',
  'Asignar content visible y conciso en español a los componentes textuales (heading, paragraph, action) y valores numéricos válidos a progress (value entre 0 y 100, total: 100)',
] as const;

export const RENDER_SIGNALS: Readonly<Record<ComponentType, string>> = {
  action: ActionSignalType.RENDER,
  box: BoxSignalType.RENDER,
  card: CardSignalType.RENDER,
  heading: HeadingSignalType.RENDER,
  paragraph: ParagraphSignalType.RENDER,
  picture: PictureSignalType.RENDER,
  progress: ProgressSignalType.RENDER,
  symbol: SymbolSignalType.RENDER,
} as const;

export const UPDATE_SIGNALS: Readonly<Record<ComponentType, string>> = {
  action: ActionSignalType.UPDATE,
  box: BoxSignalType.UPDATE,
  card: CardSignalType.UPDATE,
  heading: HeadingSignalType.UPDATE,
  paragraph: ParagraphSignalType.UPDATE,
  picture: PictureSignalType.UPDATE,
  progress: ProgressSignalType.UPDATE,
  symbol: SymbolSignalType.UPDATE,
} as const;

export const CREATED_SIGNALS: readonly string[] = [
  ActionSignalType.CREATED,
  BoxSignalType.CREATED,
  CardSignalType.CREATED,
  HeadingSignalType.CREATED,
  ParagraphSignalType.CREATED,
  PictureSignalType.CREATED,
  ProgressSignalType.CREATED,
  SymbolSignalType.CREATED,
] as const;

export const UPDATED_SIGNALS: readonly string[] = [
  ActionSignalType.UPDATED,
  BoxSignalType.UPDATED,
  CardSignalType.UPDATED,
  HeadingSignalType.UPDATED,
  ParagraphSignalType.UPDATED,
  PictureSignalType.UPDATED,
  ProgressSignalType.UPDATED,
  SymbolSignalType.UPDATED,
] as const;

export const EVENT_SIGNALS: readonly string[] = [
  ActionSignalType.EVENT,
  BoxSignalType.EVENT,
  CardSignalType.EVENT,
  HeadingSignalType.EVENT,
  ParagraphSignalType.EVENT,
  PictureSignalType.EVENT,
  ProgressSignalType.EVENT,
  SymbolSignalType.EVENT,
] as const;

export const WEB_UCAS: readonly WebUcaSummary[] = [
  { component: BOX_ID, purpose: BOX_PURPOSE, intention: BOX_INTENTION },
  { component: CARD_ID, purpose: CARD_PURPOSE, intention: CARD_INTENTION },
  { component: HEADING_ID, purpose: HEADING_PURPOSE, intention: HEADING_INTENTION },
  { component: PARAGRAPH_ID, purpose: PARAGRAPH_PURPOSE, intention: PARAGRAPH_INTENTION },
  { component: SYMBOL_ID, purpose: SYMBOL_PURPOSE, intention: SYMBOL_INTENTION },
  { component: PROGRESS_ID, purpose: PROGRESS_PURPOSE, intention: PROGRESS_INTENTION },
  { component: PICTURE_ID, purpose: PICTURE_PURPOSE, intention: PICTURE_INTENTION },
  { component: ACTION_ID, purpose: ACTION_PURPOSE, intention: ACTION_INTENTION },
] as const;

export const ROOT_SKELETON_COMPONENT: ViewComponent = {
  id: ROOT_ELEMENT_ID,
  parentId: 'body',
  component: 'box',
  purpose: 'Contenedor espacial raíz a pantalla completa de Nhiko',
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

