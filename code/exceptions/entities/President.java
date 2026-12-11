package entities;

public class President {

    private final String name;
    private final int firstYear;
    private final int lastYear;

    public President(String name, int firstYear, int lastYear) {
        if (lastYear < firstYear) { // @president.check
            throw new IllegalArgumentException( // @president.throw
                    "The last year in office (" + lastYear + ") is before the first year (" + firstYear + ")");
        }
        this.name = name; // @president.assign
        this.firstYear = firstYear;
        this.lastYear = lastYear;
    } // @president.end

    public String getName() {
        return name;
    }

    @Override
    public String toString() {
        return name + " (" + firstYear + "-" + lastYear + ")"; // @president.toString
    }
}
