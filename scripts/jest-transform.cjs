const ts = require( 'typescript' );

module.exports = {
	process( source, filename ) {
		const { outputText } = ts.transpileModule( source, {
			fileName: filename,
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES2022,
				jsx: ts.JsxEmit.ReactJSX,
				esModuleInterop: true,
			},
		} );
		return { code: outputText };
	},
};
