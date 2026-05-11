/**
 * 国际化入口
 */

import { i18n } from 'i18next';
import enUS from './en-US';
import zhCN from './zh-CN';

export const NAMESPACE = '@nocobase/plugin-auth-wecom';

export function useAuthTranslation() {
  return {
    t: (key: string, options?: any) => key,
  };
}

export const locales = {
  'en-US': enUS,
  'zh-CN': zhCN,
};
