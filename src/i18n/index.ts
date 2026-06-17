import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import en from './locales/en.json';
import es from './locales/es.json';

const resources = {
  en: { translation: en },
  es: { translation: es },
};

// Guard against an empty locales array before reading languageCode.
const deviceLocales = Localization.getLocales();
const deviceLanguage = deviceLocales.length > 0
  ? deviceLocales[0].languageCode ?? 'en'
  : 'en';

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: deviceLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
