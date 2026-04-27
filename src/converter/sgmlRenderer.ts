import * as vscode from 'vscode';
import MarkdownIt from 'markdown-it';
import deflistPlugin from 'markdown-it-deflist';

interface Token {
    type: string;
    tag: string;
    content: string;
    children?: Token[];
    level: number;
    markup?: string;
    info?: string;
    attrs?: Array<[string, string]>;
    hidden?: boolean;
}

export function convertMarkdownToSgml(markdown: string): string {
    const config = vscode.workspace.getConfiguration('mdToSgml');
    const indentSize = config.get<number>('indentSize', 2);
    const idPrefix = config.get<string>('idPrefix', '');
    const headingOffset = config.get<number>('headingOffset', 0);

    // Предобработка: извлекаем admonitions (!!!)
    const { processedMarkdown, admonitions } = extractAdmonitions(markdown);

    // Инициализируем парсер Markdown
    const md = new MarkdownIt({
        html: true,
        linkify: true,
        typographer: false
    });
    
    // Подключаем плагин для definition lists
    md.use(deflistPlugin);

    // Парсим Markdown в токены
    const tokens = md.parse(processedMarkdown, {});

    // Конвертируем токены в SGML
    const renderer = new SgmlRenderer(indentSize, idPrefix, headingOffset, admonitions);
    return renderer.render(tokens);
}

function extractAdmonitions(markdown: string): { processedMarkdown: string, admonitions: Map<string, AdmonitionData> } {
    const admonitions = new Map<string, AdmonitionData>();
    let counter = 0;
    
    // Разбиваем на строки и ищем !!! блоки вручную
    const lines = markdown.split('\n');
    const result: string[] = [];
    let i = 0;
    
    while (i < lines.length) {
        const line = lines[i];
        
        // Проверяем, начинается ли строка с !!!
        const match = line.match(/^!!! +(note|tip|important|caution|warning)(?: +"([^"]+)")?$/);
        
        if (match) {
            const type = match[1];
            const title = match[2] || '';
            
            // Собираем контент (строки с отступом 4 пробела)
            const contentLines: string[] = [];
            i++; // Пропускаем строку с !!!
            
            // Пропускаем первую пустую строку после !!!
            if (i < lines.length && lines[i].trim() === '') {
                i++;
            }
            
            // Собираем весь контент с отступом
            while (i < lines.length) {
                const currentLine = lines[i];
                
                // Если строка начинается с 4 пробелов, это контент
                if (currentLine.startsWith('    ')) {
                    contentLines.push(currentLine.substring(4));
                    i++;
                } else if (currentLine.trim() === '' && i + 1 < lines.length && lines[i + 1].startsWith('    ')) {
                    // Пустая строка между контентом - сохраняем
                    contentLines.push('');
                    i++;
                } else {
                    // Строка без отступа или конец - завершаем блок
                    break;
                }
            }
            
            const id = `__ADMONITION_${counter}__`;
            counter++;
            
            const cleanContent = contentLines.join('\n').trim();
            
            admonitions.set(id, {
                type,
                title,
                content: cleanContent
            });
            
            // Добавляем placeholder
            result.push('');
            result.push(id);
            result.push('');
        } else {
            result.push(line);
            i++;
        }
    }
    
    return { 
        processedMarkdown: result.join('\n'), 
        admonitions 
    };
}

interface AdmonitionData {
    type: string;
    title: string;
    content: string;
}

class SgmlRenderer {
    private indentSize: number;
    private idPrefix: string;
    private headingOffset: number;
    private admonitions: Map<string, AdmonitionData>;
    private currentIndent: number = 0;
    private sectionStack: number[] = [];
    private listDepth: number = 0;
    private isInternalLink: boolean = false;
    private usedIds: Map<string, number> = new Map(); // Счётчик использованных id

    constructor(indentSize: number, idPrefix: string = '', headingOffset: number = 0, admonitions: Map<string, AdmonitionData> = new Map()) {
        this.indentSize = indentSize;
        this.idPrefix = idPrefix;
        this.headingOffset = headingOffset;
        this.admonitions = admonitions;
    }

    render(tokens: any[]): string {
        let result = '';
        let i = 0;

        while (i < tokens.length) {
            const token = tokens[i];
            
            // Для заголовков пропускаем следующие два токена (inline и heading_close)
            if (token.type === 'heading_open') {
                result += this.renderToken(token, tokens, i);
                i += 3; // Пропускаем heading_open, inline, heading_close
            } else if (token.type === 'table_open') {
                // Для таблиц обрабатываем всё внутри handleTableOpen
                result += this.renderToken(token, tokens, i);
                // Пропускаем все токены до table_close включительно
                i++;
                while (i < tokens.length && tokens[i].type !== 'table_close') {
                    i++;
                }
                i++; // Пропускаем и сам table_close
            } else {
                result += this.renderToken(token, tokens, i);
                i++;
            }
        }

        // Закрываем все открытые секции
        while (this.sectionStack.length > 0) {
            this.currentIndent--;
            result += this.indent() + this.closeSectionTag(this.sectionStack.pop()!) + '\n';
        }

        return result.trim();
    }

    private renderToken(token: any, tokens: any[], index: number): string {
        switch (token.type) {
            case 'heading_open':
                return this.handleHeading(token, tokens[index + 1]);
            
            case 'heading_close':
                return '';
            
            case 'paragraph_open':
                // Проверяем, не является ли следующий inline-токен admonition placeholder
                if (index + 1 < tokens.length && tokens[index + 1].type === 'inline') {
                    const inlineContent = tokens[index + 1].content;
                    if (inlineContent.match(/^__ADMONITION_\d+__$/)) {
                        return ''; // Пропускаем paragraph_open для admonition
                    }
                }
                return this.indent() + '<para>\n';
            
            case 'paragraph_close':
                // Проверяем, не был ли это admonition
                if (index - 1 >= 0 && tokens[index - 1].type === 'inline') {
                    const inlineContent = tokens[index - 1].content;
                    if (inlineContent.match(/^__ADMONITION_\d+__$/)) {
                        return ''; // Пропускаем paragraph_close для admonition
                    }
                }
                return this.indent() + '</para>\n';
            
            case 'inline':
                // Проверяем, не является ли это admonition placeholder
                const content = token.content;
                if (content.match(/^__ADMONITION_\d+__$/)) {
                    const admonitionData = this.admonitions.get(content);
                    if (admonitionData) {
                        return this.renderAdmonition(admonitionData);
                    }
                }
                return this.renderInline(token);
            
            case 'bullet_list_open':
                this.listDepth++;
                return this.indent() + '<itemizedlist spacing="compact">\n' + this.increaseIndent();
            
            case 'bullet_list_close':
                this.listDepth--;
                return this.decreaseIndent() + this.indent() + '</itemizedlist>\n';
            
            case 'ordered_list_open':
                this.listDepth++;
                return this.indent() + '<orderedlist spacing="compact">\n' + this.increaseIndent();
            
            case 'ordered_list_close':
                this.listDepth--;
                return this.decreaseIndent() + this.indent() + '</orderedlist>\n';
            
            case 'list_item_open':
                return this.indent() + '<listitem>\n' + this.increaseIndent();
            
            case 'list_item_close':
                return this.decreaseIndent() + this.indent() + '</listitem>\n';
            
            case 'dl_open':
                return this.indent() + '<variablelist spacing="compact">\n' + this.increaseIndent();
            
            case 'dl_close':
                return this.decreaseIndent() + this.indent() + '</variablelist>\n';
            
            case 'dt_open':
                return this.indent() + '<varlistentry>\n' + this.increaseIndent() + this.indent() + '<term>\n' + this.increaseIndent();
            
            case 'dt_close':
                return this.decreaseIndent() + this.indent() + '</term>\n';
            
            case 'dd_open':
                return this.indent() + '<listitem>\n' + this.increaseIndent();
            
            case 'dd_close':
                return this.decreaseIndent() + this.indent() + '</listitem>\n' + this.decreaseIndent() + this.indent() + '</varlistentry>\n';
            
            case 'code_block':
            case 'fence':
                return this.handleCodeBlock(token);
            
            case 'blockquote_open':
                return this.indent() + '<blockquote><para>\n' + this.increaseIndent();
            
            case 'blockquote_close':
                return this.decreaseIndent() + this.indent() + '</para></blockquote>\n';
            
            case 'hr':
                return this.indent() + '<!-- horizontal rule -->\n';
            
            case 'table_open':
                return this.handleTableOpen(token, tokens, index);
            
            case 'table_close':
                // Этот случай не должен возникать, т.к. table_close пропускается в render()
                return '';
            
            case 'html_block':
                return this.indent() + '<!-- HTML: ' + token.content.trim() + ' -->\n';
            
            default:
                return '';
        }
    }

    private handleHeading(openToken: any, contentToken: any): string {
        const mdLevel = parseInt(openToken.tag.substring(1)); // h1 -> 1, h2 -> 2, etc.
        
        // Применяем смещение уровня
        let level = mdLevel + this.headingOffset;
        
        // Ограничиваем уровень в диапазоне 1-5 (sect1-sect5)
        if (level < 1) level = 1;
        if (level > 5) level = 5;
        
        // Получаем сырой текст заголовка
        const rawContent = contentToken ? contentToken.content : '';
        
        let explicitAnchor: string | undefined;
        let content: string;
        
        // Проверяем паттерн [Text](#anchor) — весь заголовок является ссылкой-якорем
        const linkAnchorMatch = this.extractLinkAnchor(contentToken);
        if (linkAnchorMatch) {
            // Используем якорь из href как id, текст ссылки как чистый заголовок
            explicitAnchor = linkAnchorMatch.anchor;
            content = linkAnchorMatch.text;
        } else {
            // Извлекаем явный якорь из атрибутов { #anchor-name ... }
            const extracted = this.extractExplicitAnchor(rawContent);
            explicitAnchor = extracted.explicitAnchor;
            // Рендерим заголовок, очищая атрибуты из последнего текстового токена
            content = contentToken ? this.renderInlineContentClean(contentToken, explicitAnchor !== undefined) : '';
        }

        // Закрываем секции более высокого или равного уровня
        // Важно: закрываем ВСЕ подходящие уровни, а не только один.
        let closeResult = '';
        while (this.sectionStack.length > 0 && this.sectionStack[this.sectionStack.length - 1] >= level) {
            this.currentIndent--;
            const closingLevel = this.sectionStack.pop()!;
            closeResult += this.indent() + this.closeSectionTag(closingLevel) + '\n';
        }

        return closeResult + this.openSectionTag(level, content, explicitAnchor);
    }
    
    // Проверяет, является ли весь контент заголовка ссылкой вида [Text](#anchor)
    // Если да — возвращает { text, anchor }, иначе null
    private extractLinkAnchor(contentToken: any): { text: string, anchor: string } | null {
        if (!contentToken || !contentToken.children) {
            return null;
        }
        
        const children = contentToken.children;
        
        // Структура должна быть: link_open, ...текстовые токены..., link_close
        if (children.length < 3) {
            return null;
        }
        if (children[0].type !== 'link_open' || children[children.length - 1].type !== 'link_close') {
            return null;
        }
        
        const href: string = children[0].attrs?.find((a: any) => a[0] === 'href')?.[1] || '';
        
        // href должен быть якорем вида #anchor
        if (!href.startsWith('#')) {
            return null;
        }
        
        const anchor = href.substring(1);
        
        // Собираем текст из токенов между link_open и link_close
        const textTokens = children.slice(1, children.length - 1);
        const text = textTokens.map((t: any) => {
            if (t.type === 'text' || t.type === 'code_inline') {
                return this.escapeXml(t.content);
            }
            return '';
        }).join('');
        
        return { text, anchor };
    }

    private openSectionTag(level: number, title: string, explicitAnchor?: string): string {
        this.sectionStack.push(level);
        const tag = `sect${level}`;
        
        // Используем явный якорь или генерируем из заголовка
        let id = '';
        if (explicitAnchor) {
            // Если есть явный якорь, используем его с префиксом
            const baseId = this.idPrefix ? `${this.idPrefix}-${explicitAnchor}` : explicitAnchor;
            id = this.uniqueId(baseId);
        } else {
            // Иначе генерируем автоматически
            id = this.generateId(title);
        }
        
        const idAttr = id ? ` id="${id}"` : '';
        
        const result = this.indent() + `<${tag}${idAttr}>\n` +
                      this.increaseIndent() +
                      this.indent() + `<title>${title}</title>\n`;
        return result;
    }
    
    /** Убирает SGML/XML-теги из отрендеренного заголовка, чтобы slug не содержал имена тегов (literal, link, …). */
    private plainTextForSlug(renderedTitle: string): string {
        return renderedTitle
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    private generateId(title: string): string {
        if (!this.idPrefix) {
            return ''; // Если префикс не задан, не генерируем id
        }

        const plain = this.plainTextForSlug(title);

        // Преобразуем в slug
        const slug = plain
            .toLowerCase()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .trim();

        return this.uniqueId(`${this.idPrefix}-${slug}`);
    }
    
    private uniqueId(baseId: string): string {
        const count = this.usedIds.get(baseId) ?? 0;
        this.usedIds.set(baseId, count + 1);
        return count === 0 ? baseId : `${baseId}-${count + 1}`;
    }
    
    private convertLocalLinkToLinkend(href: string): string {
        // Извлекаем имя файла и якорь
        // Например: "config.md" -> "config"
        // Например: "config.md#privileges-object" -> "privileges-object"
        // Например: "#execute-on-routines" -> "execute-on-routines"
        
        let slug = '';
        
        if (href.startsWith('#')) {
            // Якорь без файла (#anchor)
            slug = href.substring(1); // Убираем #
        } else if (href.includes('#')) {
            // Если есть якорь в пути к файлу, используем его
            const anchor = href.split('#')[1];
            slug = anchor;
        } else {
            // Если нет якоря, используем имя файла без расширения
            const fileName = href.replace('.md', '').replace(/\//g, '-');
            slug = fileName;
        }
        
        // Добавляем префикс, если он задан
        if (this.idPrefix) {
            return `${this.idPrefix}-${slug}`;
        }
        
        return slug;
    }

    private closeSectionTag(level: number): string {
        return `</sect${level}>`;
    }

    private renderInline(token: any): string {
        if (!token.children) {
            return '';
        }

        let result = this.indent();
        for (const child of token.children) {
            result += this.renderInlineToken(child);
        }
        result += '\n';
        return result;
    }

    private renderInlineContent(token: any): string {
        if (!token.children) {
            return this.escapeXml(token.content || '');
        }

        let result = '';
        for (const child of token.children) {
            result += this.renderInlineToken(child);
        }
        return result;
    }
    
    private renderInlineContentClean(token: any, removeAttributes: boolean): string {
        if (!token.children) {
            return this.escapeXml(token.content || '');
        }

        let result = '';
        for (let i = 0; i < token.children.length; i++) {
            const child = token.children[i];
            
            // Если это последний токен и это текст, убираем атрибуты
            if (removeAttributes && i === token.children.length - 1 && child.type === 'text') {
                const cleanContent = child.content.replace(/\s*\{\s*#[a-z0-9-_]+.*?\}\s*$/i, '');
                result += this.escapeXml(cleanContent);
            } else {
                result += this.renderInlineToken(child);
            }
        }
        return result;
    }
    
    private extractExplicitAnchor(text: string): { cleanTitle: string, explicitAnchor?: string } {
        // Ищем атрибуты в формате { #anchor-name data-toc-label="..." }
        const attrRegex = /\s*\{\s*#([a-z0-9-_]+).*?\}\s*$/i;
        const match = text.match(attrRegex);
        
        if (match) {
            const cleanTitle = text.replace(attrRegex, '').trim();
            const anchor = match[1];
            return { cleanTitle, explicitAnchor: anchor };
        }
        
        return { cleanTitle: text };
    }

    private renderInlineToken(token: any): string {
        switch (token.type) {
            case 'text':
                return this.escapeXml(token.content);
            
            case 'code_inline':
                return `<literal>${this.escapeXml(token.content)}</literal>`;
            
            case 'strong_open':
                return '<emphasis role="strong">';
            
            case 'strong_close':
                return '</emphasis>';
            
            case 'em_open':
                return '<emphasis>';
            
            case 'em_close':
                return '</emphasis>';
            
            case 's_open':
                return '<emphasis role="strikethrough">';
            
            case 's_close':
                return '</emphasis>';
            
            case 'link_open':
                const href = token.attrs?.find((attr: any) => attr[0] === 'href')?.[1] || '';
                
                // Проверяем, является ли ссылка локальной (на .md файл или якорь #...)
                if (href.endsWith('.md') || href.includes('.md#') || href.startsWith('#')) {
                    this.isInternalLink = true;
                    const linkend = this.convertLocalLinkToLinkend(href);
                    return `<link linkend="${linkend}">`;
                } else {
                    this.isInternalLink = false;
                    return `<ulink url="${this.escapeXml(href)}">`;
                }
            
            case 'link_close':
                if (this.isInternalLink) {
                    this.isInternalLink = false;
                    return '</link>';
                } else {
                    return '</ulink>';
                }
            
            case 'image':
                const src = token.attrs?.find((attr: any) => attr[0] === 'src')?.[1] || '';
                const alt = token.content || '';
                return `<mediaobject><imageobject><imagedata fileref="${this.escapeXml(src)}"/></imageobject>` +
                       `<textobject><phrase>${this.escapeXml(alt)}</phrase></textobject></mediaobject>`;
            
            case 'hardbreak':
            case 'softbreak':
                return '\n' + this.indent();
            
            default:
                return '';
        }
    }

    private handleCodeBlock(token: any): string {
        const lang = token.info ? token.info.trim() : '';
        const code = token.content.trimEnd(); // Убираем только пробелы в конце, начало оставляем
        
        // Теги programlisting всегда с начала строки, без отступов
        let result = '<programlisting';
        if (lang) {
            result += ` language="${this.escapeXml(lang)}"`;
        }
        result += '>\n';
        
        // Добавляем код как есть, БЕЗ дополнительных отступов
        const lines = code.split('\n');
        for (const line of lines) {
            result += this.escapeXml(line) + '\n';
        }
        
        result += '</programlisting>\n';
        return result;
    }

    private handleTableOpen(token: any, tokens: any[], startIndex: number): string {
        // Находим структуру таблицы
        let i = startIndex + 1;
        let colCount = 0;
        let rows: string[][] = [];

        while (i < tokens.length && tokens[i].type !== 'table_close') {
            if (tokens[i].type === 'tr_open') {
                let row: string[] = [];
                i++;
                while (tokens[i].type !== 'tr_close') {
                    if (tokens[i].type === 'th_open' || tokens[i].type === 'td_open') {
                        i++;
                        if (tokens[i].type === 'inline') {
                            row.push(this.renderInlineContent(tokens[i]));
                        }
                    }
                    i++;
                }
                rows.push(row);
                if (row.length > colCount) {
                    colCount = row.length;
                }
            }
            i++;
        }

        // Генерируем SGML для таблицы - всегда используем <informaltable>
        let result = this.indent() + '<informaltable>\n';
        this.currentIndent++;
        result += this.indent() + `<tgroup cols="${colCount}">\n`;
        this.currentIndent++;
        
        // Если строк больше одной, первая идет в thead
        if (rows.length > 1) {
            result += this.indent() + '<thead>\n';
            this.currentIndent++;
            result += this.indent() + '<row>\n';
            this.currentIndent++;
            for (const cell of rows[0]) {
                result += this.indent() + `<entry>${cell}</entry>\n`;
            }
            this.currentIndent--;
            result += this.indent() + '</row>\n';
            this.currentIndent--;
            result += this.indent() + '</thead>\n';
        }

        // Тело таблицы
        result += this.indent() + '<tbody>\n';
        this.currentIndent++;
        
        // Если строка одна, она идет в tbody. Если больше - остальные идут в tbody
        const startRow = rows.length > 1 ? 1 : 0;
        for (let j = startRow; j < rows.length; j++) {
            result += this.indent() + '<row>\n';
            this.currentIndent++;
            for (const cell of rows[j]) {
                result += this.indent() + `<entry>${cell}</entry>\n`;
            }
            this.currentIndent--;
            result += this.indent() + '</row>\n';
        }
        
        // Закрываем таблицу
        this.currentIndent--;
        result += this.indent() + '</tbody>\n';
        this.currentIndent--;
        result += this.indent() + '</tgroup>\n';
        this.currentIndent--;
        result += this.indent() + '</informaltable>\n';

        return result;
    }

    private indent(): string {
        return ' '.repeat(this.currentIndent * this.indentSize);
    }

    private increaseIndent(): string {
        this.currentIndent++;
        return '';
    }

    private decreaseIndent(): string {
        this.currentIndent--;
        return '';
    }

    private escapeXml(text: string): string {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }
    
    private renderAdmonition(data: AdmonitionData): string {
        const tagName = data.type; // note, tip, important, caution, warning
        let result = this.indent() + `<${tagName}>\n`;
        this.currentIndent++;
        
        // Добавляем title если есть
        if (data.title) {
            result += this.indent() + `<title>${this.escapeXml(data.title)}</title>\n`;
        }
        
        // Парсим контент как Markdown
        const md = new MarkdownIt({
            html: true,
            linkify: true,
            typographer: false
        });
        md.use(deflistPlugin);
        const tokens = md.parse(data.content, {});
        
        // Рендерим контент
        const contentRenderer = new SgmlRenderer(this.indentSize, this.idPrefix, this.headingOffset, new Map());
        contentRenderer.currentIndent = this.currentIndent;
        
        let i = 0;
        while (i < tokens.length) {
            const token = tokens[i];
            
            if (token.type === 'heading_open') {
                result += contentRenderer.renderToken(token, tokens, i);
                i += 3;
            } else {
                result += contentRenderer.renderToken(token, tokens, i);
                i++;
            }
        }
        
        this.currentIndent--;
        result += this.indent() + `</${tagName}>\n`;
        
        return result;
    }
}
