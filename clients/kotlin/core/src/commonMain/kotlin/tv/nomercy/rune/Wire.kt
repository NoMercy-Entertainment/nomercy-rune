// Made by tools/generate-kotlin.mjs --wire from clients/web/core/src/wire.ts. Do not edit.
package tv.nomercy.rune

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

public val wireShapes: Map<String, ShapeSpec> = mapOf(
    "Accessibility" to ShapeSpec(
        mapOf(
            "busy" to FieldSpec("boolean"),
            "checked" to FieldSpec("boolean"),
            "current" to FieldSpec("boolean"),
            "description" to FieldSpec("text"),
            "disabled" to FieldSpec("boolean"),
            "expanded" to FieldSpec("boolean"),
            "hidden" to FieldSpec("boolean"),
            "label" to FieldSpec("text"),
            "labelledBy" to FieldSpec("string"),
            "level" to FieldSpec("integer"),
            "live" to FieldSpec("string"),
            "role" to FieldSpec("string"),
            "selected" to FieldSpec("boolean"),
        ),
    ),
    "ActionData" to ShapeSpec(
        mapOf(
            "body" to FieldSpec("any"),
            "confirm" to FieldSpec("text"),
            "items" to FieldSpec("list<UiAction>"),
            "kind" to FieldSpec("string", required = true),
            "method" to FieldSpec("string"),
            "sources" to FieldSpec("list<MediaSource>"),
            "target" to FieldSpec("string", required = true),
            "thenOpen" to FieldSpec("string"),
        ),
    ),
    "Change" to ShapeSpec(
        mapOf(
            "changed" to FieldSpec("list<string>"),
            "removed" to FieldSpec("list<Removed>"),
            "updated" to FieldSpec("list<string>"),
        ),
    ),
    "FieldOption" to ShapeSpec(
        mapOf(
            "disabled" to FieldSpec("boolean"),
            "label" to FieldSpec("text", required = true),
            "value" to FieldSpec("string", required = true),
        ),
    ),
    "FieldRule" to ShapeSpec(
        mapOf(
            "accept" to FieldSpec("string"),
            "max" to FieldSpec("number"),
            "maxDate" to FieldSpec("string"),
            "maxLength" to FieldSpec("integer"),
            "min" to FieldSpec("number"),
            "minDate" to FieldSpec("string"),
            "minLength" to FieldSpec("integer"),
            "multiple" to FieldSpec("boolean"),
            "name" to FieldSpec("string", required = true),
            "options" to FieldSpec("list<FieldOption>"),
            "pattern" to FieldSpec("string"),
            "placeholder" to FieldSpec("text"),
            "readOnly" to FieldSpec("boolean"),
            "required" to FieldSpec("boolean"),
            "step" to FieldSpec("number"),
            "type" to FieldSpec("string"),
            "value" to FieldSpec("any"),
        ),
    ),
    "FocusRule" to ShapeSpec(
        mapOf(
            "entry" to FieldSpec("boolean"),
            "focusable" to FieldSpec("boolean"),
            "group" to FieldSpec("boolean"),
            "order" to FieldSpec("integer"),
            "restore" to FieldSpec("boolean"),
            "trap" to FieldSpec("boolean"),
        ),
    ),
    "MediaSource" to ShapeSpec(
        mapOf(
            "key" to FieldSpec("string", required = true),
            "provider" to FieldSpec("string", required = true),
        ),
    ),
    "PageAnswer" to ShapeSpec(
        mapOf(
            "key" to FieldSpec("list<string>", required = true),
            "slots" to FieldSpec("list<PageSlot>", required = true),
            "title" to FieldSpec("text"),
            "words" to FieldSpec("Translations"),
        ),
    ),
    "PageSlot" to ShapeSpec(
        mapOf(
            "body" to FieldSpec("any"),
            "components" to FieldSpec("list<component>", required = true),
            "key" to FieldSpec("list<string>", required = true),
            "link" to FieldSpec("string", required = true),
            "plugin" to FieldSpec("string"),
            "update" to FieldSpec("list<UpdateRule>"),
        ),
    ),
    "Problem" to ShapeSpec(
        mapOf(
            "detail" to FieldSpec("string"),
            "errors" to FieldSpec("list<ProblemError>"),
            "instance" to FieldSpec("string"),
            "status" to FieldSpec("integer", required = true),
            "title" to FieldSpec("string"),
            "traceId" to FieldSpec("string"),
            "type" to FieldSpec("string"),
        ),
    ),
    "ProblemError" to ShapeSpec(
        mapOf(
            "detail" to FieldSpec("string", required = true),
            "pointer" to FieldSpec("string", required = true),
        ),
    ),
    "Removed" to ShapeSpec(
        mapOf(
            "data" to FieldSpec("string"),
            "shows" to FieldSpec("string", required = true),
        ),
    ),
    "Translations" to ShapeSpec(
        mapOf(
            "language" to FieldSpec("string", required = true),
            "texts" to FieldSpec("map<string>", required = true),
        ),
    ),
    "UiAction" to ShapeSpec(
        mapOf(
            "action" to FieldSpec("ActionData", required = true),
            "icon" to FieldSpec("string"),
            "id" to FieldSpec("string", required = true),
            "image" to FieldSpec("string"),
            "isDestructive" to FieldSpec("boolean"),
            "isDisabled" to FieldSpec("boolean"),
            "isOn" to FieldSpec("boolean"),
            "isPrimary" to FieldSpec("boolean"),
            "key" to FieldSpec("string"),
            "title" to FieldSpec("text"),
            "undo" to FieldSpec("ActionData"),
        ),
    ),
    "UpdateRule" to ShapeSpec(
        mapOf(
            "data" to FieldSpec("string"),
            "intervalMs" to FieldSpec("integer"),
            "when" to FieldSpec("string", required = true),
        ),
    ),
    "WriteAnswer" to ShapeSpec(
        mapOf(
            "change" to FieldSpec("Change"),
            "message" to FieldSpec("text"),
            "status" to FieldSpec("string", required = true),
            "words" to FieldSpec("Translations"),
        ),
    ),
)

// The four abilities that every component of every set has, and the type of each.
public val baseProps: Map<String, String> = mapOf(
    "a11y" to "Accessibility",
    "field" to "FieldRule",
    "focus" to "FocusRule",
    "on" to "map<ActionData>",
)

public sealed interface Text {
    public data class Plain(val value: String) : Text

    public data class Keyed(val key: String, val values: JsonObject? = null) : Text

    public companion object {
        public fun fromJson(json: JsonElement?): Text? {
            json.asString()?.let { return Plain(it) }

            val obj = json as? JsonObject ?: return null

            return obj["key"].asString()?.let { Keyed(it, obj["values"] as? JsonObject) }
        }
    }
}

// One component on the wire: { component, props }.
public data class ComponentData(val component: String, val props: JsonObject) {
    public companion object {
        public fun fromJson(json: JsonElement?): ComponentData? {
            val obj = json as? JsonObject ?: return null

            return ComponentData(
                component = obj["component"].asString() ?: return null,
                props = obj["props"] as? JsonObject ?: return null,
            )
        }
    }
}

public data class Accessibility(
    val busy: Boolean? = null,
    val checked: Boolean? = null,
    val current: Boolean? = null,
    val description: Text? = null,
    val disabled: Boolean? = null,
    val expanded: Boolean? = null,
    val hidden: Boolean? = null,
    val label: Text? = null,
    val labelledBy: String? = null,
    val level: Long? = null,
    val live: String? = null,
    val role: String? = null,
    val selected: Boolean? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): Accessibility? {
            val obj = json as? JsonObject ?: return null

            return Accessibility(
                busy = obj["busy"].asBoolean(),
                checked = obj["checked"].asBoolean(),
                current = obj["current"].asBoolean(),
                description = Text.fromJson(obj["description"]),
                disabled = obj["disabled"].asBoolean(),
                expanded = obj["expanded"].asBoolean(),
                hidden = obj["hidden"].asBoolean(),
                label = Text.fromJson(obj["label"]),
                labelledBy = obj["labelledBy"].asString(),
                level = obj["level"].asLong(),
                live = obj["live"].asString(),
                role = obj["role"].asString(),
                selected = obj["selected"].asBoolean(),
            )
        }
    }
}

public data class ActionData(
    val body: JsonElement? = null,
    val confirm: Text? = null,
    val items: List<UiAction>? = null,
    val kind: String,
    val method: String? = null,
    val sources: List<MediaSource>? = null,
    val target: String,
    val thenOpen: String? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ActionData? {
            val obj = json as? JsonObject ?: return null

            return ActionData(
                body = obj["body"],
                confirm = Text.fromJson(obj["confirm"]),
                items = obj["items"].asList { v1 -> UiAction.fromJson(v1) },
                kind = obj["kind"].asString() ?: return null,
                method = obj["method"].asString(),
                sources = obj["sources"].asList { v1 -> MediaSource.fromJson(v1) },
                target = obj["target"].asString() ?: return null,
                thenOpen = obj["thenOpen"].asString(),
            )
        }
    }
}

public data class Change(
    val changed: List<String>? = null,
    val removed: List<Removed>? = null,
    val updated: List<String>? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): Change? {
            val obj = json as? JsonObject ?: return null

            return Change(
                changed = obj["changed"].asList { v1 -> v1.asString() },
                removed = obj["removed"].asList { v1 -> Removed.fromJson(v1) },
                updated = obj["updated"].asList { v1 -> v1.asString() },
            )
        }
    }
}

public data class FieldOption(
    val disabled: Boolean? = null,
    val label: Text,
    val value: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): FieldOption? {
            val obj = json as? JsonObject ?: return null

            return FieldOption(
                disabled = obj["disabled"].asBoolean(),
                label = Text.fromJson(obj["label"]) ?: return null,
                value = obj["value"].asString() ?: return null,
            )
        }
    }
}

public data class FieldRule(
    val accept: String? = null,
    val max: Double? = null,
    val maxDate: String? = null,
    val maxLength: Long? = null,
    val min: Double? = null,
    val minDate: String? = null,
    val minLength: Long? = null,
    val multiple: Boolean? = null,
    val name: String,
    val options: List<FieldOption>? = null,
    val pattern: String? = null,
    val placeholder: Text? = null,
    val readOnly: Boolean? = null,
    val required: Boolean? = null,
    val step: Double? = null,
    val type: String? = null,
    val value: JsonElement? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): FieldRule? {
            val obj = json as? JsonObject ?: return null

            return FieldRule(
                accept = obj["accept"].asString(),
                max = obj["max"].asDouble(),
                maxDate = obj["maxDate"].asString(),
                maxLength = obj["maxLength"].asLong(),
                min = obj["min"].asDouble(),
                minDate = obj["minDate"].asString(),
                minLength = obj["minLength"].asLong(),
                multiple = obj["multiple"].asBoolean(),
                name = obj["name"].asString() ?: return null,
                options = obj["options"].asList { v1 -> FieldOption.fromJson(v1) },
                pattern = obj["pattern"].asString(),
                placeholder = Text.fromJson(obj["placeholder"]),
                readOnly = obj["readOnly"].asBoolean(),
                required = obj["required"].asBoolean(),
                step = obj["step"].asDouble(),
                type = obj["type"].asString(),
                value = obj["value"],
            )
        }
    }
}

public data class FocusRule(
    val entry: Boolean? = null,
    val focusable: Boolean? = null,
    val group: Boolean? = null,
    val order: Long? = null,
    val restore: Boolean? = null,
    val trap: Boolean? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): FocusRule? {
            val obj = json as? JsonObject ?: return null

            return FocusRule(
                entry = obj["entry"].asBoolean(),
                focusable = obj["focusable"].asBoolean(),
                group = obj["group"].asBoolean(),
                order = obj["order"].asLong(),
                restore = obj["restore"].asBoolean(),
                trap = obj["trap"].asBoolean(),
            )
        }
    }
}

public data class MediaSource(
    val key: String,
    val provider: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): MediaSource? {
            val obj = json as? JsonObject ?: return null

            return MediaSource(
                key = obj["key"].asString() ?: return null,
                provider = obj["provider"].asString() ?: return null,
            )
        }
    }
}

public data class PageAnswer(
    val key: List<String>,
    val slots: List<PageSlot>,
    val title: Text? = null,
    val words: Translations? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): PageAnswer? {
            val obj = json as? JsonObject ?: return null

            return PageAnswer(
                key = obj["key"].asList { v1 -> v1.asString() } ?: return null,
                slots = obj["slots"].asList { v1 -> PageSlot.fromJson(v1) } ?: return null,
                title = Text.fromJson(obj["title"]),
                words = Translations.fromJson(obj["words"]),
            )
        }
    }
}

public data class PageSlot(
    val body: JsonElement? = null,
    val components: List<ComponentData>,
    val key: List<String>,
    val link: String,
    val plugin: String? = null,
    val update: List<UpdateRule>? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): PageSlot? {
            val obj = json as? JsonObject ?: return null

            return PageSlot(
                body = obj["body"],
                components = obj["components"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                key = obj["key"].asList { v1 -> v1.asString() } ?: return null,
                link = obj["link"].asString() ?: return null,
                plugin = obj["plugin"].asString(),
                update = obj["update"].asList { v1 -> UpdateRule.fromJson(v1) },
            )
        }
    }
}

public data class Problem(
    val detail: String? = null,
    val errors: List<ProblemError>? = null,
    val instance: String? = null,
    val status: Long,
    val title: String? = null,
    val traceId: String? = null,
    val type: String? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): Problem? {
            val obj = json as? JsonObject ?: return null

            return Problem(
                detail = obj["detail"].asString(),
                errors = obj["errors"].asList { v1 -> ProblemError.fromJson(v1) },
                instance = obj["instance"].asString(),
                status = obj["status"].asLong() ?: return null,
                title = obj["title"].asString(),
                traceId = obj["traceId"].asString(),
                type = obj["type"].asString(),
            )
        }
    }
}

public data class ProblemError(
    val detail: String,
    val pointer: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ProblemError? {
            val obj = json as? JsonObject ?: return null

            return ProblemError(
                detail = obj["detail"].asString() ?: return null,
                pointer = obj["pointer"].asString() ?: return null,
            )
        }
    }
}

public data class Removed(
    val data: String? = null,
    val shows: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): Removed? {
            val obj = json as? JsonObject ?: return null

            return Removed(
                data = obj["data"].asString(),
                shows = obj["shows"].asString() ?: return null,
            )
        }
    }
}

public data class Translations(
    val language: String,
    val texts: Map<String, String>,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): Translations? {
            val obj = json as? JsonObject ?: return null

            return Translations(
                language = obj["language"].asString() ?: return null,
                texts = obj["texts"].asMap { v1 -> v1.asString() } ?: return null,
            )
        }
    }
}

public data class UiAction(
    val action: ActionData,
    val icon: String? = null,
    val id: String,
    val image: String? = null,
    val isDestructive: Boolean? = null,
    val isDisabled: Boolean? = null,
    val isOn: Boolean? = null,
    val isPrimary: Boolean? = null,
    val key: String? = null,
    val title: Text? = null,
    val undo: ActionData? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): UiAction? {
            val obj = json as? JsonObject ?: return null

            return UiAction(
                action = ActionData.fromJson(obj["action"]) ?: return null,
                icon = obj["icon"].asString(),
                id = obj["id"].asString() ?: return null,
                image = obj["image"].asString(),
                isDestructive = obj["isDestructive"].asBoolean(),
                isDisabled = obj["isDisabled"].asBoolean(),
                isOn = obj["isOn"].asBoolean(),
                isPrimary = obj["isPrimary"].asBoolean(),
                key = obj["key"].asString(),
                title = Text.fromJson(obj["title"]),
                undo = ActionData.fromJson(obj["undo"]),
            )
        }
    }
}

public data class UpdateRule(
    val data: String? = null,
    val intervalMs: Long? = null,
    val `when`: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): UpdateRule? {
            val obj = json as? JsonObject ?: return null

            return UpdateRule(
                data = obj["data"].asString(),
                intervalMs = obj["intervalMs"].asLong(),
                `when` = obj["when"].asString() ?: return null,
            )
        }
    }
}

public data class WriteAnswer(
    val change: Change? = null,
    val message: Text? = null,
    val status: String,
    val words: Translations? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): WriteAnswer? {
            val obj = json as? JsonObject ?: return null

            return WriteAnswer(
                change = Change.fromJson(obj["change"]),
                message = Text.fromJson(obj["message"]),
                status = obj["status"].asString() ?: return null,
                words = Translations.fromJson(obj["words"]),
            )
        }
    }
}
