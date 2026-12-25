import tsPlugin from '@typescript-eslint/eslint-plugin';
import parser from '@typescript-eslint/parser';

export default [
	{
		files: [ 'src/**/*.{ts,tsx}' ],
		languageOptions: { parser },
		plugins: { '@typescript-eslint': tsPlugin },
		rules: {
			eqeqeq: 'error',
			'no-debugger': 'error',
			'no-var': 'error',
			'@typescript-eslint/no-unused-vars': 'error',
		},
	},
];
