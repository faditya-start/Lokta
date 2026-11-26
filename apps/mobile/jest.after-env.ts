import { configure } from '@testing-library/react-native';

// Full-app router renders run in parallel workers; the default 1 s wait for findBy*/waitFor
// is too tight under load and made screen tests flaky.
configure({ asyncUtilTimeout: 5000 });
