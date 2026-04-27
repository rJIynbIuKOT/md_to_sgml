# Markdown to PostgreSQL SGML Preview

Расширение для VSCode, которое в реальном времени превращает Markdown в SGML
(DocBook) — формат, в котором написана документация **PostgreSQL**.

Открываешь `.md`, нажимаешь `Ctrl+K V` — справа появляется готовый SGML.

## Возможности

- **Live Preview** — SGML обновляется по мере редактирования Markdown.
- **Копирование и скачивание** — кнопки прямо в panel preview.
- **Настройка вывода** — отступы, префикс для `id` секций, сдвиг уровней заголовков.
- **Admonitions** — поддерживаются блоки `!!! note / warning / tip` (стиль MkDocs).
- **Definition lists** — `term : definition` корректно конвертируются в `<variablelist>`.
- **DocBook-совместимый SGML** — `<sect1>`, `<itemizedlist>`, `<programlisting>`, `<table>` и т.п.

## Настройки

`Settings` → искать `Markdown to SGML`.

| Настройка | Тип | По умолчанию | Описание |
|-----------|-----|--------------|----------|
| `mdToSgml.indentSize` | number | `1` | Количество пробелов отступа в SGML |
| `mdToSgml.idPrefix` | string | `""` | Префикс для `id` секций (например, `ldap2pg` → `ldap2pg-section-name`) |
| `mdToSgml.headingOffset` | number | `0` | Сдвиг уровней заголовков (`1` превращает `##` в `sect3`, `-2` — `####` в `sect2`) |
| `mdToSgml.autoRefresh` | boolean | `true` | Автоматически обновлять preview |
| `mdToSgml.syncScroll` | boolean | `true` | Синхронизировать прокрутку (в разработке) |

## Использование

### Открыть preview

- `Ctrl+K V` (Windows/Linux) или `Cmd+K V` (macOS) — preview справа.
- Или иконка preview в правом верхнем углу редактора Markdown-файла.
- Или Command Palette (`Ctrl+Shift+P`):
  - `Markdown: Open SGML Preview` — preview в текущей колонке;
  - `Markdown: Open SGML Preview to the Side` — preview справа;
  - `Markdown: Copy SGML to Clipboard` — скопировать готовый SGML.

### Кнопки в panel preview

- **Copy SGML** — скопировать содержимое в буфер обмена.
- **Download** — сохранить как `.sgml` файл рядом с исходником.

## Поддерживаемые элементы Markdown

### Заголовки

```markdown
# Заголовок 1
## Заголовок 2
### Заголовок 3
```

Конвертируется в `<sect1>`, `<sect2>`, `<sect3>` и т.д. Секции автоматически
закрываются при переходе на верхний уровень.

### Форматирование текста

```markdown
**Жирный текст**
*Курсив*
`Код`
```

```sgml
<emphasis role="bold">Жирный текст</emphasis>
<emphasis>Курсив</emphasis>
<literal>Код</literal>
```

### Списки

Ненумерованный:

```markdown
- Элемент 1
- Элемент 2
```

```sgml
<itemizedlist>
 <listitem>
  <para>Элемент 1</para>
 </listitem>
 <listitem>
  <para>Элемент 2</para>
 </listitem>
</itemizedlist>
```

Нумерованный:

```markdown
1. Первый
2. Второй
```

```sgml
<orderedlist>
 <listitem>
  <para>Первый</para>
 </listitem>
 <listitem>
  <para>Второй</para>
 </listitem>
</orderedlist>
```

### Definition lists

```markdown
PostgreSQL
:   объектно-реляционная СУБД с открытым исходным кодом
```

Конвертируется в `<variablelist>` / `<varlistentry>` / `<term>` / `<listitem>`.

### Блоки кода

````markdown
```python
def hello():
    print("Hello")
```
````

```sgml
<programlisting language="python">
def hello():
    print("Hello")
</programlisting>
```

### Ссылки

```markdown
[Текст ссылки](https://example.com)
```

```sgml
<ulink url="https://example.com">Текст ссылки</ulink>
```

### Цитаты и admonitions

```markdown
> Это цитата

!!! note
    Это заметка

!!! warning "Внимание"
    Будьте осторожны
```

Цитаты `>` превращаются в `<blockquote>`, а блоки `!!!` — в `<note>`,
`<warning>`, `<tip>` и т.п.

### Таблицы

```markdown
| Заголовок 1 | Заголовок 2 |
|-------------|-------------|
| Ячейка 1    | Ячейка 2    |
```

Конвертируется в `<table><tgroup><thead>...</thead><tbody>...</tbody></tgroup></table>`.

### Изображения

```markdown
![Alt текст](image.png)
```

Конвертируется в `<mediaobject>` с `<imageobject>` и `<textobject>`.

## Команды

| Команда | Горячая клавиша |
|---------|-----------------|
| `md-to-sgml.openPreview` | — |
| `md-to-sgml.openPreviewToSide` | `Ctrl+K V` / `Cmd+K V` |
| `md-to-sgml.copySgml` | — |

## Известные ограничения

- Сложные таблицы с объединением ячеек не поддерживаются.
- HTML внутри Markdown превращается в SGML-комментарии.
- Некоторые расширенные возможности Markdown (footnotes и т.п.) могут работать неполно.

## Лицензия

[MIT](LICENSE)
