import '@fontsource-variable/plus-jakarta-sans/index.css';
import { mountShop, shopCss } from './shop.ts';

const style = document.createElement('style');
style.textContent = shopCss;
document.head.append(style);
mountShop(document.getElementById('shop')!);
