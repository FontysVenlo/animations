public class President {

    private final String fullName;
    private final int birthYear;
    private final String party;
    private final int firstYear;
    private final int lastYear;

    public President(String fullName, int birthYear, String party,
                     int firstYear, int lastYear) {
        this.fullName = fullName;
        this.birthYear = birthYear;
        this.party = party;
        this.firstYear = firstYear;
        this.lastYear = lastYear;
    }

    public String getFullName() {
        return fullName; // @getFullName
    }

    public int getBirthYear() {
        return birthYear; // @getBirthYear
    }

    public String getParty() {
        return party; // @getParty
    }

    public int yearsServed() {
        return lastYear - firstYear; // @yearsServed
    }

    @Override
    public String toString() {
        return fullName + " born in: " + birthYear;
    }
}
