# Сборка и установка расширения

Шпаргалка для меня же: как с нуля собрать `.vsix` и поставить расширение в VSCode.

## Требования

- Node.js **>= 16** (рекомендуется 18 или 20)
- npm (идёт вместе с Node.js)
- `@vscode/vsce` — упаковщик расширений VSCode

Проверка версии:

```bash
node --version
npm --version
```

Если используется `nvm`:

```bash
nvm install 20
nvm use 20
```

## 1. Установка зависимостей

В корне репозитория:

```bash
npm install
```

Это поставит `markdown-it`, `markdown-it-deflist`, TypeScript, типы для VSCode и т.п.

## 2. Установка `vsce` (один раз)

`vsce` нужен, чтобы упаковывать расширение в `.vsix`. Ставим глобально:

```bash
npm install -g @vscode/vsce
```

Проверка:

```bash
vsce --version
```

## 3. Компиляция TypeScript

```bash
npm run compile
```

Скомпилированные `.js` появятся в папке `out/`.

В режиме разработки удобнее watch:

```bash
npm run watch
```

## 4. Сборка `.vsix` пакета

```bash
npm run package
```

Под капотом запускается `vsce package --out md-to-sgml.vsix`, который:

1. Перед упаковкой выполняет `vscode:prepublish` → `npm run compile`.
2. Учитывает `.vscodeignore` и не кладёт в пакет лишнее (`src/`, `*.ts`, source maps, `tsconfig.json` и т.д.).
3. Кладёт в пакет `package.json`, `README.md`, `LICENSE`, скомпилированный `out/` и продакшн-зависимости из `node_modules/`.

В результате в корне всегда появляется файл с одним и тем же именем:

```
md-to-sgml.vsix
```

Реальная версия расширения берётся из поля `"version"` в `package.json` (она внутри пакета, в `extension.vsixmanifest`), имя файла на это никак не влияет.

> Если надо собрать пакет с версией в имени (например, для GitHub Releases), запусти руками: `vsce package` — получишь `md-to-sgml-preview-<version>.vsix`.

## 5. Установка `.vsix` в VSCode

### Способ 1: через GUI

1. Открыть VSCode.
2. Перейти в Extensions (`Ctrl+Shift+X`).
3. Нажать `…` (три точки) в правом верхнем углу панели Extensions.
4. Выбрать **Install from VSIX…**.
5. Выбрать собранный `md-to-sgml.vsix`.
6. Перезагрузить VSCode (`Developer: Reload Window`).

### Способ 2: через командную строку

```bash
code --install-extension md-to-sgml.vsix
```

Удалить расширение:

```bash
code --uninstall-extension rJIynbIuKOT.md-to-sgml-preview
```

(`rJIynbIuKOT` — значение поля `publisher` из `package.json`.)

## 6. Запуск в режиме разработки (без сборки `.vsix`)

1. Открыть папку проекта в VSCode.
2. Нажать `F5` (или `Run > Start Debugging`).
3. Откроется новое окно **Extension Development Host** с подгруженным расширением.
4. В этом окне открыть любой `.md` файл и нажать `Ctrl+K V` — справа должен появиться SGML preview.

Параметры запуска лежат в `.vscode/launch.json`, перед запуском автоматически вызывается задача `npm: watch` из `.vscode/tasks.json`.

## 7. Полезные команды

```bash
# Линтинг
npm run lint

# Только компиляция
npm run compile

# Watch-режим для разработки
npm run watch

# Сборка .vsix
npm run package
```

## 8. Что делать, если что-то пошло не так

- **`vsce: command not found`** → `npm install -g @vscode/vsce`.
- **`Cannot find module 'vscode'`** → `npm install && npm run compile`.
- **`.vsix` получается слишком большим** → проверить `.vscodeignore`, чтобы туда не уезжали `node_modules/typescript`, `eslint`, `@types/*` и т.п. Эти модули `dev`-зависимости и в рантайме не нужны.
- **Preview не открывается** → убедиться, что открыт именно `.md` файл; проверить консоль Developer Tools (`Help → Toggle Developer Tools`) на ошибки.
- **Команды расширения не появляются** → переустановить `.vsix`, выполнить `Developer: Reload Window`.

## 9. Чек-лист перед релизом

1. Поднять `version` в `package.json`.
2. `npm run lint` — без ошибок.
3. `npm run compile` — без ошибок.
4. `npm run package` — собрался свежий `.vsix`.
5. Установить `.vsix` в чистый VSCode и проверить базовый сценарий (`Ctrl+K V` на `example.md`).
6. Закоммитить обновлённый `md-to-sgml.vsix`:

    ```bash
    git add md-to-sgml.vsix
    git commit -m "Release vX.Y.Z"
    ```

    (Файл `md-to-sgml.vsix` явно разрешён в `.gitignore` через `!md-to-sgml.vsix`, поэтому `-f` не нужен.)
