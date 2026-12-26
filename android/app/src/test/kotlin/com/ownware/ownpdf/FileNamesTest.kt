package com.ownware.ownpdf

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FileNamesTest {
    @Test fun `a name keeps its letters and loses only what can harm`() {
        assertEquals("合同 signed (1).pdf", safeName("合同 signed (1).pdf"))
        assertEquals("_etc_passwd", safeName("../etc/passwd"))
        assertEquals("a_b_c.pdf", safeName("a/b\\c.pdf"))
        assertEquals("x_.pdf", safeName(" x\n.pdf "))
        assertEquals("file", safeName(" .. "))
    }

    @Test fun `a long name keeps its ending`() {
        val name = safeName("a".repeat(300) + ".pdf")
        assertEquals(120, name.length)
        assertTrue(name.endsWith("a.pdf"))
        assertEquals(120, safeName("b".repeat(300)).length)
    }

    @Test fun `a file from another app gets a name and an ending`() {
        assertEquals("bill.pdf", arrivedName("bill", "pdf"))
        assertEquals("bill.PDF", arrivedName("bill.PDF", "pdf"))
        assertEquals("document.pdf", arrivedName(null, "pdf"))
        assertEquals("document", arrivedName(" ", null))
    }

    @Test fun `only a number names a file that arrived`() {
        assertEquals("12", arrivedId("${HOME}incoming/12"))
        for (address in listOf("${HOME}incoming/", "${HOME}incoming/1/2", "${HOME}incoming/..", "${HOME}index.html", "https://example.com/incoming/1", "1")) assertEquals(address, null, arrivedId(address))
    }
}
