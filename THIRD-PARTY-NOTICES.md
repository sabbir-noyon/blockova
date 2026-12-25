# Third-party notices

Blockova uses the WordPress block editor, WordPress PHP APIs and WordPress-provided JavaScript packages. The host WordPress installation supplies these dependencies and their licenses. The build declares the editor dependencies in its generated `.asset.php` files.

The npm and Composer lockfiles record the third-party development and verification dependencies. Their own license files and copyright notices apply. Source, dependency pins and build instructions are available in this repository. Distributions should preserve applicable notices for any separately bundled material.

Composer's generated autoloader includes its license in `vendor/composer/LICENSE`. Retain that file with the runtime autoloader. The webpack runtime used by the compiled editor entry is distributed under the following terms.

## webpack (MIT)

```text
Copyright JS Foundation and other contributors

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```
