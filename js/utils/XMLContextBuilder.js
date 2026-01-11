/**
 * XMLContextBuilder.js
 * AI 프롬프트용 XML 형식 컨텍스트 생성기
 *
 * 클래스의 상태를 구조화된 XML 형식으로 변환하여
 * AI가 이해하기 쉬운 컨텍스트를 제공합니다.
 *
 * @example
 * const builder = new XMLContextBuilder('GameState');
 * builder
 *     .addProperty('score', 1000)
 *     .addProperty('level', 5)
 *     .addSection('Player', (section) => {
 *         section.addProperty('health', 100);
 *         section.addProperty('position', { x: 10, y: 20 });
 *     });
 * const xml = builder.build();
 */
export class XMLContextBuilder {
    /**
     * @param {string} rootTag - 루트 XML 태그명
     */
    constructor(rootTag) {
        this.rootTag = rootTag;
        this.content = [];
        this.indent = 0;
    }

    /**
     * XML 특수 문자 이스케이프
     * @private
     */
    _escapeXML(str) {
        if (typeof str !== 'string') return str;
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    /**
     * 들여쓰기 문자열 생성
     * @private
     */
    _getIndent() {
        return '    '.repeat(this.indent);
    }

    /**
     * 값을 XML 형식으로 변환
     * @private
     */
    _valueToXML(value) {
        if (value === null) return 'null';
        if (value === undefined) return 'undefined';
        if (typeof value === 'boolean') return value.toString();
        if (typeof value === 'number') return value.toString();
        if (typeof value === 'string') return this._escapeXML(value);
        if (Array.isArray(value)) {
            if (value.length === 0) return '[]';
            return value
                .map((item) => `<Item>${this._valueToXML(item)}</Item>`)
                .join('\n' + this._getIndent() + '    ');
        }
        if (typeof value === 'object') {
            return JSON.stringify(value);
        }
        return String(value);
    }

    /**
     * 속성 추가
     * @param {string} name - 속성명
     * @param {*} value - 속성값
     * @returns {XMLContextBuilder} 메서드 체이닝을 위한 this
     */
    addProperty(name, value) {
        const indent = this._getIndent();
        const xmlValue = this._valueToXML(value);

        if (Array.isArray(value) && value.length > 0) {
            this.content.push(`${indent}<Property name="${name}">`);
            this.indent++;
            this.content.push(`${this._getIndent()}${xmlValue}`);
            this.indent--;
            this.content.push(`${indent}</Property>`);
        } else {
            this.content.push(`${indent}<Property name="${name}">${xmlValue}</Property>`);
        }

        return this;
    }

    /**
     * 섹션 추가
     * @param {string} sectionName - 섹션명
     * @param {Function} callback - 섹션 내용을 구성하는 콜백 함수
     * @returns {XMLContextBuilder} 메서드 체이닝을 위한 this
     */
    addSection(sectionName, callback) {
        const indent = this._getIndent();
        this.content.push(`${indent}<${sectionName}>`);

        this.indent++;
        const section = new XMLContextBuilder(sectionName);
        section.indent = this.indent;
        callback(section);
        this.content.push(...section.content);
        this.indent--;

        this.content.push(`${indent}</${sectionName}>`);

        return this;
    }

    /**
     * XML 문자열 생성
     * @returns {string} 생성된 XML 문자열
     */
    build() {
        const lines = [`<${this.rootTag}>`, ...this.content, `</${this.rootTag}>`];
        return lines.join('\n').trim();
    }
}

export default XMLContextBuilder;
