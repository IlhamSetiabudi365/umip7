package dev.umip7.agent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class CoreTest {
    private val screen = Screen(
        app = "com.example.notes", appLabel = "Notes", width = 1080, height = 2400,
        elements = listOf(
            Element(1, "New note", "Button", clickable = true),
            Element(2, "Search", "EditText", clickable = true, editable = true),
            Element(3, "Wi-Fi", "Switch", clickable = true, checked = false),
            Element(4, "Welcome to Notes", "TextView"),
            Element(5, "Delete all", "Button", clickable = true),
        ),
    )
    private val apps = listOf("Notes", "Say \"Hi\"", "Back\\slash")

    @Test fun parsesEveryMove() {
        assertEquals(Action.Tap(1, "open"), Action.parse("""{"reason":"open","action":"tap","element":1}""", screen, apps))
        assertEquals(Action.Type(2, "milk", true), Action.parse("""{"reason":"","action":"type","element":2,"text":"milk","submit":true}""", screen, apps))
        assertEquals(Action.Scroll("down"), Action.parse("""{"reason":"","action":"scroll","direction":"down"}""", screen, apps))
        assertEquals(Action.OpenApp("Notes"), Action.parse("""{"reason":"","action":"open_app","app":"Notes"}""", screen, apps))
        assertEquals(Action.Done("ok"), Action.parse("""{"reason":"","action":"done","summary":"ok"}""", screen, apps))
        assertEquals(Action.Back(), Action.parse("""{"reason":"","action":"back"}""", screen, apps))
    }

    @Test fun rejectsElementsAndAppsThatDoNotExist() {
        assertThrows(IllegalArgumentException::class.java) { Action.parse("""{"action":"tap","element":99}""", screen, apps) }
        assertThrows(IllegalArgumentException::class.java) { Action.parse("""{"action":"type","element":1,"text":"x","submit":false}""", screen, apps) }
        assertThrows(IllegalArgumentException::class.java) { Action.parse("""{"action":"open_app","app":"Nope"}""", screen, apps) }
    }

    @Test fun grammarListsOnlyRealElementsAndApps() {
        val g = Grammar.step(screen, apps)
        assertTrue(g.contains("ws (\"1\" | \"2\" | \"3\" | \"5\")"))  // 4 is plain text, not tappable
        assertTrue(g.contains("field ::= \"2\""))
        assertTrue(g.contains("""app ::= "\"Notes\"" | "\"Say \\\"Hi\\\"\"" | "\"Back\\\\slash\"""""))
        assertTrue(g.startsWith("root ::= "))
    }

    @Test fun grammarDropsMovesThatCannotApply() {
        val empty = screen.copy(elements = listOf(Element(1, "Hello", "TextView")))
        val g = Grammar.step(empty, emptyList())
        assertFalse(g.contains("tap ::="))
        assertFalse(g.contains("type ::="))
        assertFalse(g.contains("open ::="))
        assertTrue(g.contains("move ::= scroll | back | home | wait | ask | done"))
    }

    @Test fun grammarGuardsRemoveMovesThatWouldRepeat() {
        val blocked = setOf("tap:1", "open_app:Notes", "scroll:up", "back", "wait")
        val g = Grammar.step(screen, apps, allowDone = false, blocked = blocked, allowAsk = false)
        assertTrue(g.contains("\"\\\"tap\\\",\" ws \"\\\"element\\\":\" ws (\"2\" | \"3\" | \"5\")"))
        assertTrue(g.contains("\"\\\"long_press\\\",\" ws \"\\\"element\\\":\" ws (\"1\" | \"2\""))  // only the tap was blocked
        assertFalse(g.contains("\"\\\"Notes\\\"\""))
        assertFalse(g.contains("\"\\\"up\\\"\""))
        assertTrue(g.contains("move ::= tap | longpress | type | scroll | home | open\n"))
    }

    @Test fun grammarFallsBackToDoneWhenNothingIsLeft() {
        val bare = screen.copy(elements = emptyList())
        val all = Action.SCROLL_DIRECTIONS.map { "scroll:$it" }.toSet() + setOf("back", "home", "wait")
        assertTrue(Grammar.step(bare, emptyList(), allowDone = false, blocked = all, allowAsk = false).contains("move ::= done\n"))
    }

    @Test fun checkStyleIsPerModelNotPerTask() {
        assertEquals(ModelProfile.CheckStyle.THINK, ModelProfile.checkStyle("MiniCPM5-1B-Q4_K_M.gguf", canThink = true))
        assertEquals(ModelProfile.CheckStyle.BRIEF, ModelProfile.checkStyle("MiniCPM5-1B-Q4_K_M.gguf", canThink = false))
        assertEquals(ModelProfile.CheckStyle.BRIEF, ModelProfile.checkStyle("Qwen3.5-0.8B-Q4_K_M.gguf", canThink = true))
        assertEquals(ModelProfile.CheckStyle.BRIEF, ModelProfile.checkStyle("LFM2.5-1.2B-Instruct-Q4_K_M.gguf", canThink = false))
        assertTrue(Grammar.BRIEF_YES_NO.startsWith("root ::= \"Goal: \" w \"\\nNow: \" w \"\\nAnswer: \""))
        assertFalse(Prompt.CHECK_SYSTEM_BRIEF.contains("\n"))
    }

    @Test fun planChoosesOnlyAnInstalledAppOrNone() {
        val g = Grammar.plan(apps)
        assertTrue(g.contains("app ::= \"\\\"Notes\\\"\""))
        assertTrue(g.trimEnd().lines().first { it.startsWith("app ::=") }.endsWith("\"\\\"none\\\"\""))
        assertTrue(g.startsWith("root ::= \"{\" ws \"\\\"plan\\\":\" ws sentence \",\" ws \"\\\"app\\\":\" ws app"))
        assertTrue(Prompt.planUser("do it", apps).startsWith("Task: do it\n\nInstalled apps: Notes, "))
        assertFalse(Prompt.PLAN_SYSTEM.contains("\n"))
    }

    @Test fun moveKeysIdentifyTheTarget() {
        assertEquals("tap:3", Action.Tap(3).key)
        assertEquals("open_app:Notes", Action.OpenApp("Notes").key)
        assertEquals("scroll:down", Action.Scroll("down").key)
        assertEquals("back", Action.Back().key)
    }

    @Test fun questionsAndSummariesAreWords() {
        val g = Grammar.step(screen, apps)
        assertTrue(g.contains("ask ::= ") && g.substringAfter("ask ::= ").substringBefore("\n").endsWith("sentence"))
        assertTrue(g.contains("word ::= [A-Za-z0-9] "))
        assertTrue(Grammar.plan(apps).contains("sentence ::= "))
    }

    @Test fun promptShowsStateAndHistory() {
        val text = Prompt.user("do something", apps, listOf(Prompt.Step("Tap \"New note\"", "done")), screen)
        assertTrue(text.contains("3. Switch \"Wi-Fi\" [off]"))
        assertTrue(text.contains("2. EditText \"Search\" [text field]"))
        assertTrue(text.contains("4. TextView \"Welcome to Notes\" [text]"))
        assertTrue(text.contains("1. Tap \"New note\" -> done"))
        assertTrue(text.startsWith("Task: do something"))
    }

    @Test fun promptAndGrammarHaveNoTaskSpecificWords() {
        val words = Regex("\\b(alarm|timer|clock|dark mode|bluetooth|wifi|wi-fi|contact|message|youtube|chrome|settings)\\b", RegexOption.IGNORE_CASE)
        assertNull(words.find(Prompt.SYSTEM))
        assertNull(words.find(Prompt.PLAN_SYSTEM))
        assertNull(words.find(Grammar.step(screen.copy(elements = emptyList()), emptyList())))
    }

    @Test fun riskyMovesNeedApproval() {
        assertNotNull(Policy.approvalReason(Action.Tap(5), screen))
        assertNull(Policy.approvalReason(Action.Tap(1), screen))
        assertNull(Policy.approvalReason(Action.Type(2, "milk", false), screen))
        assertNull(Policy.approvalReason(Action.Scroll("down"), screen))
    }
}
