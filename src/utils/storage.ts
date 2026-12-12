export const storage = {
  saveCode: (code: string): boolean => {
    try {
      localStorage.setItem('mruby-code', code);
      return true;
    } catch (e) {
      console.error('Failed to save code', e);
      return false;
    }
  },

  loadCode: (): string => {
    try {
      return localStorage.getItem('mruby-code') ?? '# mruby code';
    } catch (e) {
      console.error('Failed to load code', e);
      return '# mruby code';
    }
  },

  clearCode: () => {
    try {
      localStorage.removeItem('mruby-code');
    } catch (e) {
      console.error('Failed to clear code', e);
    }
  }
};
